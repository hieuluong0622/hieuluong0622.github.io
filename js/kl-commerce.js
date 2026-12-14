document.addEventListener('DOMContentLoaded', () => {
    const btnTiktok = document.getElementById('btn-mode-tiktok');
    const btnGrid = document.getElementById('btn-mode-grid');
    const tiktokContainer = document.getElementById('tiktok-view-container');
    const gridContainer = document.getElementById('grid-view-container');
    const viewport = document.getElementById('tiktok-viewport');
    const items = viewport ? Array.from(viewport.querySelectorAll('.tiktok-item')) : [];
    const prevBtn = document.getElementById('feed-prev-btn');
    const nextBtn = document.getElementById('feed-next-btn');
    const feedCounter = document.getElementById('feed-counter');
    const toastEl = document.getElementById('tiktok-toast');

    let isGlobalMuted = true;
    let currentActiveIndex = -1;
    let isUserPaused = false;
    let toastTimeout = null;
    let progressRafId = null;

    const showToast = (message) => {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add('show');
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toastEl.classList.remove('show');
        }, 1600);
    };

    const formatTime = (sec) => {
        if (!Number.isFinite(sec) || sec < 0) return '0:00';
        const mins = Math.floor(sec / 60);
        const secs = Math.floor(sec % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const playVideoSafe = (vid) => {
        if (!vid) return;
        vid.preload = 'auto';
        vid.muted = isGlobalMuted;
        const playPromise = vid.play();
        if (playPromise !== undefined) {
            playPromise.catch(() => {
                vid.muted = true;
                vid.play().catch(() => {});
            });
        }
    };

    const updateFeedControls = (activeIndex) => {
        const total = items.length;
        const clamped = Math.max(0, Math.min(activeIndex, total - 1));
        if (feedCounter && total > 0) {
            feedCounter.textContent = `${clamped + 1} / ${total}`;
        }
        if (prevBtn) prevBtn.disabled = clamped <= 0;
        if (nextBtn) nextBtn.disabled = clamped >= total - 1;
    };

    const itemControls = new Map();

    const syncProgressUI = (item) => {
        const ctrl = itemControls.get(item);
        if (!ctrl) return;
        const { vid, fill, scrubTime } = ctrl;
        const duration = vid.duration;
        const pct = Number.isFinite(duration) && duration > 0
            ? Math.min(100, Math.max(0, (vid.currentTime / duration) * 100))
            : 0;
        fill.style.width = `${pct}%`;
        if (Number.isFinite(duration) && duration > 0) {
            scrubTime.textContent = `${formatTime(vid.currentTime)} / ${formatTime(duration)}`;
        }
    };

    const startProgressLoop = () => {
        cancelAnimationFrame(progressRafId);
        const tick = () => {
            if (tiktokContainer.classList.contains('hidden')) return;
            const activeItem = items[currentActiveIndex];
            if (!activeItem) return;
            const ctrl = itemControls.get(activeItem);
            if (!ctrl || ctrl.vid.paused) return;
            syncProgressUI(activeItem);
            progressRafId = requestAnimationFrame(tick);
        };
        progressRafId = requestAnimationFrame(tick);
    };

    const spawnHeartBurst = (item, clientX, clientY) => {
        const rect = item.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const rot = (Math.random() * 32 - 16).toFixed(1);
        const heart = document.createElement('div');
        heart.className = 'tiktok-heart-burst';
        heart.style.left = `${x}px`;
        heart.style.top = `${y}px`;
        heart.style.setProperty('--heart-rot', `${rot}deg`);
        heart.innerHTML = '<i class="fas fa-heart"></i>';
        item.appendChild(heart);
        setTimeout(() => heart.remove(), 780);
    };

    const toggleActivePause = () => {
        const activeItem = items[currentActiveIndex];
        if (!activeItem) return;
        const vid = activeItem.querySelector('video');
        if (!vid) return;
        if (vid.paused) {
            isUserPaused = false;
            playVideoSafe(vid);
        } else {
            isUserPaused = true;
            vid.pause();
        }
    };

    items.forEach((item, idx) => {
        const vid = item.querySelector('video');
        if (!vid) return;

        // Center play indicator when paused
        const playIndicator = document.createElement('div');
        playIndicator.className = 'tiktok-play-indicator';
        playIndicator.setAttribute('aria-hidden', 'true');
        playIndicator.innerHTML = '<i class="fas fa-play"></i>';
        item.appendChild(playIndicator);

        // Scrubbable bottom progress bar
        const progressWrap = document.createElement('div');
        progressWrap.className = 'tiktok-progress-wrap';
        progressWrap.setAttribute('role', 'slider');
        progressWrap.setAttribute('aria-label', 'Video progress');
        progressWrap.innerHTML = `
            <div class="tiktok-scrub-time">0:00 / 0:00</div>
            <div class="tiktok-progress-track">
                <div class="tiktok-progress-fill">
                    <div class="tiktok-progress-thumb"></div>
                </div>
            </div>
        `;
        item.appendChild(progressWrap);

        const fill = progressWrap.querySelector('.tiktok-progress-fill');
        const scrubTime = progressWrap.querySelector('.tiktok-scrub-time');
        itemControls.set(item, { vid, progressWrap, fill, scrubTime });

        vid.addEventListener('play', () => {
            item.classList.remove('is-paused');
            if (idx === currentActiveIndex) startProgressLoop();
        });

        vid.addEventListener('pause', () => {
            item.classList.add('is-paused');
        });

        vid.addEventListener('timeupdate', () => {
            syncProgressUI(item);
        });

        vid.addEventListener('loadedmetadata', () => {
            syncProgressUI(item);
        });

        // Pointer scrubbing (mouse + touch)
        let isScrubbing = false;
        let wasPlayingBeforeScrub = false;

        const seekFromClientX = (clientX) => {
            const rect = progressWrap.getBoundingClientRect();
            if (rect.width <= 0) return;
            const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
            fill.style.width = `${frac * 100}%`;
            if (Number.isFinite(vid.duration) && vid.duration > 0) {
                const targetTime = frac * vid.duration;
                vid.currentTime = targetTime;
                scrubTime.textContent = `${formatTime(targetTime)} / ${formatTime(vid.duration)}`;
            }
        };

        progressWrap.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            isScrubbing = true;
            wasPlayingBeforeScrub = !vid.paused;
            progressWrap.classList.add('scrubbing');
            if (progressWrap.setPointerCapture) {
                progressWrap.setPointerCapture(e.pointerId);
            }
            if (vid.preload === 'none') vid.preload = 'auto';
            seekFromClientX(e.clientX);
        });

        progressWrap.addEventListener('pointermove', (e) => {
            if (!isScrubbing) return;
            e.stopPropagation();
            seekFromClientX(e.clientX);
        });

        const endScrub = (e) => {
            if (!isScrubbing) return;
            e.stopPropagation();
            isScrubbing = false;
            progressWrap.classList.remove('scrubbing');
            if (wasPlayingBeforeScrub && vid.paused) {
                playVideoSafe(vid);
            }
        };

        progressWrap.addEventListener('pointerup', endScrub);
        progressWrap.addEventListener('pointercancel', endScrub);
        progressWrap.addEventListener('click', (e) => e.stopPropagation());

        // Single tap (pause/play) vs Double tap (like + heart burst)
        let pointerStartX = 0;
        let pointerStartY = 0;
        let movedDuringPress = false;
        let lastTapTime = 0;
        let singleTapTimer = null;

        item.addEventListener('pointerdown', (e) => {
            pointerStartX = e.clientX;
            pointerStartY = e.clientY;
            movedDuringPress = false;
        });

        item.addEventListener('pointermove', (e) => {
            if (Math.abs(e.clientX - pointerStartX) > 10 || Math.abs(e.clientY - pointerStartY) > 10) {
                movedDuringPress = true;
            }
        });

        item.addEventListener('click', (e) => {
            if (movedDuringPress) return;
            if (e.target.closest('button, a, .tiktok-progress-wrap')) return;

            const now = Date.now();
            if (now - lastTapTime < 250) {
                clearTimeout(singleTapTimer);
                lastTapTime = 0;
                const likeBtn = item.querySelector('.action-like-btn');
                if (likeBtn) likeBtn.classList.add('liked');
                spawnHeartBurst(item, e.clientX, e.clientY);
            } else {
                lastTapTime = now;
                clearTimeout(singleTapTimer);
                singleTapTimer = setTimeout(() => {
                    if (idx === currentActiveIndex) {
                        toggleActivePause();
                    }
                }, 230);
            }
        });
    });

    const updateActiveVideo = (forcePlay = false) => {
        if (!viewport || tiktokContainer.classList.contains('hidden')) return;
        const itemHeight = viewport.clientHeight;
        if (itemHeight <= 0) return;

        const activeIndex = Math.max(0, Math.min(Math.round(viewport.scrollTop / itemHeight), items.length - 1));
        const changed = activeIndex !== currentActiveIndex;
        if (changed) {
            currentActiveIndex = activeIndex;
            isUserPaused = false;
        }
        updateFeedControls(activeIndex);

        items.forEach((item, idx) => {
            const vid = item.querySelector('video');
            if (!vid) return;
            if (idx === activeIndex) {
                if (changed || forcePlay || (!isUserPaused && vid.paused)) {
                    playVideoSafe(vid);
                }
            } else {
                if (idx === activeIndex + 1 && vid.preload === 'none') {
                    vid.preload = 'metadata';
                }
                if (!vid.paused) vid.pause();
                if (vid.readyState > 0) {
                    vid.currentTime = 0;
                    syncProgressUI(item);
                }
            }
        });
    };

    const toggleGlobalMute = () => {
        isGlobalMuted = !isGlobalMuted;
        document.querySelectorAll('.tiktok-sound-mute-btn').forEach(b => {
            b.innerHTML = isGlobalMuted ? '<i class="fas fa-volume-xmark"></i>' : '<i class="fas fa-volume-high"></i>';
            b.setAttribute('aria-pressed', (!isGlobalMuted).toString());
        });
        items.forEach(item => {
            const vid = item.querySelector('video');
            if (vid) vid.muted = isGlobalMuted;
        });
        showToast(isGlobalMuted ? 'Muted' : 'Sound on');
    };

    if (btnTiktok && btnGrid && tiktokContainer && gridContainer) {
        btnTiktok.addEventListener('click', () => {
            btnTiktok.classList.add('active');
            btnGrid.classList.remove('active');
            tiktokContainer.classList.remove('hidden');
            gridContainer.classList.remove('active');
            isUserPaused = false;
            updateActiveVideo(true);
        });

        btnGrid.addEventListener('click', () => {
            btnGrid.classList.add('active');
            btnTiktok.classList.remove('active');
            tiktokContainer.classList.add('hidden');
            gridContainer.classList.add('active');
            cancelAnimationFrame(progressRafId);
            items.forEach(item => {
                const vid = item.querySelector('video');
                if (vid && !vid.paused) vid.pause();
            });
        });
    }

    if (viewport) {
        let scrollTimeout;
        viewport.addEventListener('scroll', () => {
            clearTimeout(scrollTimeout);
            scrollTimeout = setTimeout(() => updateActiveVideo(false), 120);
        }, { passive: true });

        document.addEventListener('keydown', (e) => {
            if (tiktokContainer.classList.contains('hidden')) return;
            const fullMenu = document.getElementById('fullscreen-menu');
            if (fullMenu && fullMenu.classList.contains('active')) return;
            const tag = document.activeElement ? document.activeElement.tagName : '';

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                viewport.scrollBy({ top: viewport.clientHeight, behavior: 'smooth' });
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                viewport.scrollBy({ top: -viewport.clientHeight, behavior: 'smooth' });
            } else if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'BUTTON', 'A'].includes(tag)) {
                e.preventDefault();
                toggleActivePause();
            } else if ((e.key === 'm' || e.key === 'M') && !['INPUT', 'TEXTAREA'].includes(tag)) {
                e.preventDefault();
                toggleGlobalMute();
            }
        });
    }

    if (prevBtn && viewport) {
        prevBtn.addEventListener('click', () => {
            viewport.scrollBy({ top: -viewport.clientHeight, behavior: 'smooth' });
        });
    }

    if (nextBtn && viewport) {
        nextBtn.addEventListener('click', () => {
            viewport.scrollBy({ top: viewport.clientHeight, behavior: 'smooth' });
        });
    }

    document.querySelectorAll('.tiktok-sound-mute-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleGlobalMute();
        });
    });

    document.querySelectorAll('.action-like-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            btn.classList.toggle('liked');
        });
    });

    document.querySelectorAll('.tiktok-actions-col .action-item').forEach(btn => {
        if (btn.querySelector('.fa-share')) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const shareUrl = window.location.href;
                if (navigator.clipboard && window.isSecureContext) {
                    navigator.clipboard.writeText(shareUrl).then(() => {
                        showToast('Link copied!');
                    }).catch(() => {
                        showToast('Link ready to share');
                    });
                } else {
                    showToast('Link copied!');
                }
            });
        }
    });

    viewport.scrollTop = 0;
    updateActiveVideo(true);
    window.addEventListener('load', () => updateActiveVideo(false));
    setTimeout(() => updateActiveVideo(false), 200);
});
