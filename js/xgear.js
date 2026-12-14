document.addEventListener('DOMContentLoaded', () => {
    const toggleNotesBtn = document.getElementById('toggleNotesBtn');
    const notesDrawer = document.getElementById('notesDrawer');

    if (toggleNotesBtn && notesDrawer) {
        toggleNotesBtn.addEventListener('click', () => {
            const isOpen = notesDrawer.classList.toggle('open');
            toggleNotesBtn.classList.toggle('active', isOpen);
        });
    }

    // Grid/Filmstrip Mode Switcher logic
    const gridBtn = document.getElementById('view-grid-btn');
    const filmBtn = document.getElementById('view-filmstrip-btn');
    const posterContainer = document.getElementById('poster-container');
    const filmstripNavBtns = document.getElementById('filmstripNavBtns');
    const filmPrevBtn = document.getElementById('filmPrevBtn');
    const filmNextBtn = document.getElementById('filmNextBtn');

    if (gridBtn && filmBtn && posterContainer) {
        gridBtn.addEventListener('click', () => {
            gridBtn.classList.add('active');
            filmBtn.classList.remove('active');
            posterContainer.classList.remove('filmstrip-mode');
            if (filmstripNavBtns) filmstripNavBtns.classList.remove('active');
        });

        filmBtn.addEventListener('click', () => {
            filmBtn.classList.add('active');
            gridBtn.classList.remove('active');
            posterContainer.classList.add('filmstrip-mode');
            if (filmstripNavBtns) filmstripNavBtns.classList.add('active');
        });
    }

    if (filmPrevBtn && filmNextBtn && posterContainer) {
        filmPrevBtn.addEventListener('click', () => {
            posterContainer.scrollBy({ left: -340, behavior: 'smooth' });
        });
        filmNextBtn.addEventListener('click', () => {
            posterContainer.scrollBy({ left: 340, behavior: 'smooth' });
        });
    }

    // Parallax Tilt Effect (Chỉ chạy khi ở chế độ Grid, tự động ngắt ở Filmstrip)
    const isDesktop = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!isDesktop) return;

    const cards = document.querySelectorAll('.poster-card');

    cards.forEach(card => {
        let bounds;
        const glare = card.querySelector('.holo-glare');

        const updateBounds = () => {
            bounds = card.getBoundingClientRect();
        };

        const handleMouseMove = (e) => {
            // Nếu đang ở chế độ filmstrip thì bỏ qua hiệu ứng nghiêng
            if (posterContainer.classList.contains('filmstrip-mode')) return;

            if (!bounds) updateBounds();
            const mouseX = e.clientX - bounds.left;
            const mouseY = e.clientY - bounds.top;

            const percentX = (mouseX / bounds.width) * 100;
            const percentY = (mouseY / bounds.height) * 100;

            const rotateX = ((mouseY - bounds.height / 2) / (bounds.height / 2)) * -11;
            const rotateY = ((mouseX - bounds.width / 2) / (bounds.width / 2)) * 11;

            card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.025, 1.025, 1.025)`;

            if (glare) {
                glare.style.setProperty('--glare-x', `${percentX}%`);
                glare.style.setProperty('--glare-y', `${percentY}%`);
            }
        };

        const handleMouseLeave = () => {
            card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)';
            card.style.transition = 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)';
        };

        const handleMouseEnter = () => {
            updateBounds();
            card.style.transition = 'none';
        };

        card.addEventListener('mouseenter', handleMouseEnter);
        card.addEventListener('mousemove', handleMouseMove);
        card.addEventListener('mouseleave', handleMouseLeave);
    });
});
