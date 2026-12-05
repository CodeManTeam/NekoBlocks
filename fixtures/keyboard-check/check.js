// Visible state changes only; no automatic movement or collision.
onStart(() => {
  setVar('keyboard-check-0', 0);
  setVar('keyboard-check-1', 0);
  setVar('keyboard-check-2', 1);
  setVar('keyboard-check-3', 0);
  setVar('keyboard-check-4', 0);
  forever(() => {
    setVar('keyboard-check-0', 0);
    setVar('keyboard-check-1', 0);
    if (keyPressed('38')) {
      setVar('keyboard-check-0', 1);
      setVar('keyboard-check-2', 0);
      setVar('keyboard-check-3', 1);
    }
    if (keyPressed('87')) { setVar('keyboard-check-1', 1); }
    changeVar('keyboard-check-4', 1);
    wait(0.1);
  });
});
