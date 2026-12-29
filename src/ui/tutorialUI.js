/**
 * Stone Breaker — Interactive Onboarding Tutorial Mentor HUD & Graduation Overlay.
 * Strictly <= 18 words per prompt, non-occluding placement, >= 44x44pt Skip & controls.
 */

export function renderTutorialHUD(tut, { onSkip }) {
  const hud = document.getElementById('tutorial-hud');
  if (!tut || tut.completed || !tut.step) {
    hud.classList.add('hidden');
    return;
  }
  hud.classList.remove('hidden');

  const s = tut.step;
  const pipsEl = document.getElementById('tut-pips');
  pipsEl.innerHTML = '';
  for (let lesson = 1; lesson <= 4; lesson++) {
    const pip = document.createElement('span');
    pip.className = `tut-pip${lesson < s.lesson ? ' done' : (lesson === s.lesson ? ' active' : '')}`;
    pipsEl.appendChild(pip);
  }

  document.getElementById('tut-title').textContent = s.title;

  const promptEl = document.getElementById('tut-prompt');
  const nudgeEl = document.getElementById('tut-nudge');
  if (tut.celebrateText) {
    promptEl.textContent = tut.celebrateText;
    promptEl.classList.remove('hidden');
    nudgeEl.classList.add('hidden');
  } else if (tut.nudgeText) {
    promptEl.classList.add('hidden');
    nudgeEl.textContent = tut.nudgeText;
    nudgeEl.classList.remove('hidden');
  } else {
    promptEl.textContent = s.prompt;
    promptEl.classList.remove('hidden');
    nudgeEl.classList.add('hidden');
  }

  document.getElementById('btn-tut-skip').onclick = onSkip;
}

export function renderTutorialGraduation(container, { onBeginRun, onReplay, inRun = false }) {
  const ctaLabel = inRun ? 'RETURN TO RUN' : 'CHOOSE GO BOWL & BEGIN RUN';
  container.innerHTML = `
    <div class="panel title-hero" style="max-width:640px;">
      <div class="grad-emblem-wrap">
        <img class="grad-emblem" src="./assets/ui/mentor_carver.webp" alt="The Stone Carver" draggable="false" />
      </div>
      <h2 class="panel-title">APPRENTICE OF THE BOARD</h2>
      <p class="panel-sub" style="color:#88f4ff;font-weight:700;">READY FOR THE DESCENT!</p>
      <p class="panel-sub">You mastered Liberties &amp; Capturing, Sente Denial, Chain Lightning combos, and breaking Two-Eye fortresses with Bomb Stone.</p>
      <div class="cta-row">
        <button id="btn-grad-start" class="btn primary">${ctaLabel}</button>
        <button id="btn-grad-replay" class="btn">REPLAY TUTORIAL</button>
      </div>
    </div>
  `;
  container.querySelector('#btn-grad-start').onclick = onBeginRun;
  container.querySelector('#btn-grad-replay').onclick = onReplay;
}
