document.addEventListener("DOMContentLoaded", () => {
    const timerDisplay = document.querySelector(".tn");
    const startTime = Date.now();

    function updateTimer() {
        const elapsedTime = Date.now() - startTime;

        const minutes = String(Math.floor(elapsedTime / 60000)).padStart(2, '0');
        const seconds = String(Math.floor((elapsedTime % 60000) / 1000)).padStart(2, '0');

        timerDisplay.textContent = `${minutes}:${seconds}`;
    }

    setInterval(updateTimer, 1000);
});