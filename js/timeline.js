document.addEventListener('DOMContentLoaded', () => {
    const dock = document.getElementById('nle-timeline-dock');
    const trackArea = document.getElementById('nle-track-area');
    const clips = Array.from(document.querySelectorAll('.nle-clip'));
    const playhead = document.getElementById('nle-playhead');
    const timecodeEl = document.getElementById('nle-timecode');
    const statusLabel = document.getElementById('nle-status-label');
    const tooltipEl = document.getElementById('nle-scrub-tooltip');
    const toggleBtn = document.getElementById('nle-toggle-btn');
    const timecodeTrigger = document.getElementById('nle-timecode-trigger');

    if (!dock || !trackArea || !playhead || !timecodeEl || clips.length === 0) return;

    const TOTAL_FRAMES = 60 * 24; // 1-minute sequence @ 24fps
    const NAV_OFFSET = 64;
    let segments = [];
    let isScrubbing = false;
    let dragStartX = 0;
    let didDrag = false;
    let pressedClip = null;
    let scrollRaf = null;

    const formatSMPTE = (frac) => {
        const clamped = Math.min(1, Math.max(0, frac));
        const total = Math.round(clamped * TOTAL_FRAMES);
        const mins = Math.floor(total / (60 * 24));
        const secs = Math.floor((total % (60 * 24)) / 24);
        const frames = total % 24;
        return `00:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
    };

    const computeSegments = () => {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const rawStarts = clips.map((clip, i) => {
            if (i === 0) return 0;
            const id = clip.getAttribute('data-target');
            const el = document.getElementById(id);
            if (!el) return (i / clips.length) * maxScroll;
            return Math.max(0, Math.min(el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET, maxScroll));
        });

        // Ensure strictly non-decreasing starts
        for (let i = 1; i < rawStarts.length; i++) {
            if (rawStarts[i] < rawStarts[i - 1]) rawStarts[i] = rawStarts[i - 1];
        }

        // Compute visual widths with a readable minimum floor (15%)
        const rawSpans = rawStarts.map((s, i) => {
            const end = i < rawStarts.length - 1 ? rawStarts[i + 1] : maxScroll;
            return Math.max(1, end - s);
        });
        const totalSpan = rawSpans.reduce((a, b) => a + b, 0);
        const minWeight = 0.15;
        const weights = rawSpans.map(sp => Math.max(minWeight, sp / totalSpan));
        const weightSum = weights.reduce((a, b) => a + b, 0);

        let cursor = 0;
        segments = clips.map((clip, i) => {
            const w = weights[i] / weightSum;
            const startY = i === 0 ? 0 : Math.ceil(rawStarts[i]);
            const endY = i < rawStarts.length - 1 ? Math.ceil(rawStarts[i + 1]) : maxScroll;
            const label = clip.querySelector('span:last-child')?.textContent || '';
            const seg = {
                clip,
                label,
                startY,
                endY: Math.max(startY + 1, endY),
                startFrac: cursor,
                endFrac: cursor + w
            };
            clip.style.flex = `${(w * 100).toFixed(3)} 0 0%`;
            cursor += w;
            return seg;
        });
        if (segments.length > 0) {
            segments[segments.length - 1].endFrac = 1;
        }
    };

    const scrollYToFrac = (y) => {
        if (!segments.length) return 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        if (y <= 0) return 0;
        if (y >= maxScroll - 1) return 1;
        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            const isLast = i === segments.length - 1;
            if (y < seg.endY || isLast) {
                const local = Math.min(1, Math.max(0, (y - seg.startY) / (seg.endY - seg.startY)));
                return seg.startFrac + local * (seg.endFrac - seg.startFrac);
            }
        }
        return 0;
    };

    const fracToScrollY = (frac) => {
        if (!segments.length) return 0;
        const f = Math.min(1, Math.max(0, frac));
        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            const isLast = i === segments.length - 1;
            if (f < seg.endFrac || isLast) {
                const span = Math.max(0.0001, seg.endFrac - seg.startFrac);
                const local = Math.min(1, Math.max(0, (f - seg.startFrac) / span));
                return seg.startY + local * (seg.endY - seg.startY);
            }
        }
        return 0;
    };

    const segmentAtFrac = (frac) => {
        const f = Math.min(1, Math.max(0, frac));
        for (let i = 0; i < segments.length; i++) {
            if (f < segments[i].endFrac - 0.0005 || i === segments.length - 1) return segments[i];
        }
        return segments[0];
    };

    const updateTooltip = (frac) => {
        if (!tooltipEl) return;
        const seg = segmentAtFrac(frac);
        const clampedPos = Math.min(88, Math.max(12, frac * 100));
        tooltipEl.style.left = `${clampedPos}%`;
        tooltipEl.textContent = `${formatSMPTE(frac)} • ${seg ? seg.label : ''}`;
    };

    const syncUI = (overrideFrac = null) => {
        const frac = overrideFrac !== null ? overrideFrac : scrollYToFrac(window.scrollY);
        const pct = Math.min(100, Math.max(0, frac * 100));
        playhead.style.left = `${pct}%`;
        timecodeEl.textContent = formatSMPTE(frac);
        trackArea.setAttribute('aria-valuenow', String(Math.round(pct)));

        const activeSeg = segmentAtFrac(frac);
        segments.forEach(seg => {
            seg.clip.classList.toggle('active', seg === activeSeg);
        });

        if (isScrubbing) {
            updateTooltip(frac);
        }
    };

    const getFracFromClientX = (clientX) => {
        const rect = trackArea.getBoundingClientRect();
        if (rect.width <= 0) return 0;
        return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    };

    trackArea.addEventListener('pointerdown', (e) => {
        isScrubbing = true;
        didDrag = false;
        dragStartX = e.clientX;
        pressedClip = e.target.closest('.nle-clip');
        dock.classList.add('scrubbing');
        if (statusLabel) statusLabel.textContent = 'SCRUBBING';
        if (trackArea.setPointerCapture) {
            try { trackArea.setPointerCapture(e.pointerId); } catch (_) {}
        }
        const frac = getFracFromClientX(e.clientX);
        updateTooltip(frac);
    });

    trackArea.addEventListener('pointermove', (e) => {
        const frac = getFracFromClientX(e.clientX);
        if (!isScrubbing) {
            updateTooltip(frac);
            return;
        }
        if (Math.abs(e.clientX - dragStartX) > 5) {
            didDrag = true;
        }
        if (didDrag) {
            const targetY = fracToScrollY(frac);
            window.scrollTo({ top: targetY, behavior: 'instant' });
            syncUI(frac);
        }
    });

    const endScrub = (e) => {
        if (!isScrubbing) return;
        const frac = getFracFromClientX(e.clientX);
        const clickedClip = pressedClip;
        pressedClip = null;
        isScrubbing = false;
        dock.classList.remove('scrubbing');
        if (statusLabel) statusLabel.textContent = '24 FPS • SEQ 01';

        if (!didDrag) {
            const seg = clickedClip
                ? segments.find(s => s.clip === clickedClip)
                : segmentAtFrac(frac);
            if (seg) {
                const targetY = clickedClip ? (seg.startY > 0 ? seg.startY + 2 : 0) : fracToScrollY(frac);
                window.scrollTo({ top: targetY, behavior: 'smooth' });
            }
        } else {
            syncUI();
        }
    };

    trackArea.addEventListener('pointerup', endScrub);
    trackArea.addEventListener('pointercancel', endScrub);

    trackArea.addEventListener('keydown', (e) => {
        const step = 0.05;
        const current = scrollYToFrac(window.scrollY);
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            window.scrollTo({ top: fracToScrollY(current + step), behavior: 'smooth' });
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            window.scrollTo({ top: fracToScrollY(current - step), behavior: 'smooth' });
        } else if (e.key === 'Home') {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (e.key === 'End') {
            e.preventDefault();
            window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        }
    });

    const setCollapsed = (collapsed) => {
        dock.classList.toggle('collapsed', collapsed);
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-expanded', String(!collapsed));
            toggleBtn.setAttribute('aria-label', collapsed ? 'Expand timeline' : 'Collapse timeline');
            toggleBtn.innerHTML = collapsed
                ? '<i class="fas fa-film"></i>'
                : '<i class="fas fa-chevron-down"></i>';
        }
    };

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            setCollapsed(!dock.classList.contains('collapsed'));
        });
    }

    if (timecodeTrigger) {
        timecodeTrigger.addEventListener('click', () => {
            if (dock.classList.contains('collapsed')) {
                setCollapsed(false);
            }
        });
    }

    window.addEventListener('scroll', () => {
        if (isScrubbing) return;
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
            scrollRaf = null;
            syncUI();
        });
    }, { passive: true });

    window.addEventListener('resize', () => {
        computeSegments();
        syncUI();
    }, { passive: true });

    window.addEventListener('load', () => {
        computeSegments();
        syncUI();
    });

    computeSegments();
    syncUI();
});
