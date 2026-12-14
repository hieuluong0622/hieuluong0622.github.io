document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('renderRunCanvas');
    const ctx = canvas.getContext('2d');
    const overlay = document.getElementById('gameOverlay');
    const overlayTitle = document.getElementById('overlayTitle');
    const overlayDesc = document.getElementById('overlayDesc');
    const startBtn = document.getElementById('startBtn');
    const hudProgress = document.getElementById('hudProgress');
    const hudBest = document.getElementById('hudBest');
    const container = document.getElementById('canvasContainer');

    let audioCtx = null;
    const playJumpSfx = () => {
        try {
            if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (audioCtx.state === 'suspended') audioCtx.resume();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(280, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(750, audioCtx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.1);
        } catch (e) {}
    };

    const playCrashSfx = () => {
        try {
            if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (audioCtx.state === 'suspended') audioCtx.resume();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(140, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(30, audioCtx.currentTime + 0.18);
            gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.18);
        } catch (e) {}
    };

    let bestScore = parseInt(localStorage.getItem('render_run_best') || '0', 10);
    hudBest.textContent = `${bestScore}%`;

    const OBSTACLE_LABELS = [
        'Urgent Fix!',
        'Crash: 0x05',
        'Disk Full',
        'Media Offline',
        'Scope Creep',
        'Final_v99.mp4'
    ];

    let isPlaying = false;
    let frameCount = 0;
    let score = 0;
    let speed = 4.2;

    const groundY = 245;

    const player = {
        x: 65,
        y: groundY - 32,
        w: 32,
        h: 30,
        vy: 0,
        gravity: 0.65,
        isGrounded: true
    };

    let obstacles = [];

    const resetGame = () => {
        player.y = groundY - 32;
        player.vy = 0;
        player.isGrounded = true;
        obstacles = [];
        score = 0;
        speed = 4.2;
        frameCount = 0;
        hudProgress.textContent = '0%';
    };

    const triggerJump = () => {
        if (!isPlaying) return;
        if (player.isGrounded) {
            player.vy = -11.5;
            player.isGrounded = false;
            playJumpSfx();
        }
    };

    const startGame = () => {
        resetGame();
        isPlaying = true;
        overlay.classList.add('hidden');
    };

    const gameOver = () => {
        isPlaying = false;
        playCrashSfx();
        if (score > bestScore) {
            bestScore = score;
            localStorage.setItem('render_run_best', bestScore.toString());
            hudBest.textContent = `${bestScore}%`;
        }
        overlayTitle.textContent = score >= 100 ? 'Export Complete!' : 'Render Failed!';
        overlayDesc.textContent = score >= 100 
            ? `Congratulations! You delivered the cut with ${score}% render stability.`
            : `Encountered an unexpected error at ${score}%. Deadline caught up with you.`;
        startBtn.innerHTML = '<i class="fas fa-redo"></i> Re-Render';
        overlay.classList.remove('hidden');
    };

    const spawnObstacle = () => {
        const label = OBSTACLE_LABELS[Math.floor(Math.random() * OBSTACLE_LABELS.length)];
        ctx.font = 'bold 11px monospace';
        const textWidth = ctx.measureText(label).width;
        const w = Math.max(textWidth + 14, 55);
        const h = 26;

        obstacles.push({
            x: canvas.width + 10,
            y: groundY - h,
            w: w,
            h: h,
            label: label
        });
    };

    let nextSpawnCounter = 90;

    const update = () => {
        if (!isPlaying) return;
        frameCount++;

        if (frameCount % 6 === 0) {
            score += 1;
            hudProgress.textContent = `${score}%`;
        }

        if (frameCount % 300 === 0 && speed < 8.5) {
            speed += 0.35;
        }

        player.vy += player.gravity;
        player.y += player.vy;

        if (player.y >= groundY - player.h) {
            player.y = groundY - player.h;
            player.vy = 0;
            player.isGrounded = true;
        }

        nextSpawnCounter--;
        if (nextSpawnCounter <= 0) {
            spawnObstacle();
            nextSpawnCounter = Math.floor(Math.random() * 50) + Math.max(50, 95 - Math.floor(speed * 4));
        }

        for (let i = obstacles.length - 1; i >= 0; i--) {
            const obs = obstacles[i];
            obs.x -= speed;

            if (
                player.x + 4 < obs.x + obs.w &&
                player.x + player.w - 4 > obs.x &&
                player.y + 4 < obs.y + obs.h &&
                player.y + player.h > obs.y + 4
            ) {
                gameOver();
                return;
            }

            if (obs.x + obs.w < -20) {
                obstacles.splice(i, 1);
            }
        }
    };

    const draw = () => {
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        const timecodeStep = 45;
        const offset = (frameCount * (speed * 0.4)) % timecodeStep;
        for (let x = -offset; x < canvas.width; x += timecodeStep) {
            ctx.beginPath();
            ctx.moveTo(x, groundY + 1);
            ctx.lineTo(x, groundY + 12);
            ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(canvas.width, groundY);
        ctx.stroke();

        ctx.fillStyle = '#1e1e1e';
        ctx.strokeStyle = '#444444';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(player.x, player.y, player.w, player.h - 6, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#00dfd8';
        ctx.fillRect(player.x + 3, player.y + 3, player.w - 6, player.h - 12);

        ctx.fillStyle = '#333333';
        ctx.fillRect(player.x + (player.w / 2) - 3, player.y + player.h - 6, 6, 6);
        ctx.fillRect(player.x + 5, player.y + player.h - 1, player.w - 10, 2);

        ctx.fillStyle = isPlaying ? '#00ff88' : '#ff4757';
        ctx.beginPath();
        ctx.arc(player.x + player.w - 5, player.y + player.h - 8, 1.8, 0, Math.PI * 2);
        ctx.fill();

        obstacles.forEach(obs => {
            ctx.fillStyle = '#221518';
            ctx.strokeStyle = '#ff3b30';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(obs.label, obs.x + (obs.w / 2), obs.y + 16);
        });
    };

    const gameLoop = () => {
        update();
        draw();
        requestAnimationFrame(gameLoop);
    };
    requestAnimationFrame(gameLoop);

    startBtn.addEventListener('click', startGame);

    window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp') {
            if (!isPlaying && !overlay.classList.contains('hidden')) {
                e.preventDefault();
                startGame();
            } else if (isPlaying) {
                e.preventDefault();
                triggerJump();
            }
        }
    });

    container.addEventListener('touchstart', (e) => {
        if (!isPlaying && !overlay.classList.contains('hidden')) {
            startGame();
        } else if (isPlaying) {
            e.preventDefault();
            triggerJump();
        }
    }, { passive: false });

    container.addEventListener('mousedown', (e) => {
        if (e.target === startBtn) return;
        if (isPlaying) {
            triggerJump();
        }
    });
});
