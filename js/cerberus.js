document.addEventListener('DOMContentLoaded', () => {
    const player = document.getElementById('arena-player');
    const cards = document.querySelectorAll('.channel-card');

    cards.forEach((card, index) => {
        card.addEventListener('click', () => {
            const vid = card.getAttribute('data-vid');
            if (!vid) return;

            cards.forEach((c, i) => {
                c.classList.remove('active');
                const badgeText = c.querySelector('.channel-status-text');
                if (badgeText) {
                    badgeText.textContent = `FEED 0${i + 1}`;
                }
            });

            card.classList.add('active');
            const activeBadgeText = card.querySelector('.channel-status-text');
            if (activeBadgeText) {
                activeBadgeText.textContent = 'ON AIR';
            }

            if (player) {
                player.src = `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0&modestbranding=1`;
            }
        });
    });
});
