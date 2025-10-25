import React, { useState, useEffect } from 'react';
import { getPomodoroState } from '../lib/storage';  // Fix: Remove unused setPomodoroState
import { POMODORO_MODES } from '../lib/time';
import type { PomodoroState } from '../lib/storage';  // Fix: Import PomodoroState for typing

const Popup: React.FC = () => {
  const [state, setState] = useState<PomodoroState>({  // Fix: Type useState with PomodoroState
    mode: 'focus' as keyof typeof POMODORO_MODES,
    endsAt: null,
    running: false,
    cycleCount: 0,
  });
  const [timeLeft, setTimeLeft] = useState('00:00');
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    loadState();
    const interval = setInterval(() => {
      if (state.running && state.endsAt) {
        const left = Math.max(0, state.endsAt - Date.now());
        setTimeLeft(formatTime(left / 1000));
        if (left === 0) loadState(); // Reload on end
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [state]);

  const loadState = async () => {
    const pom = await getPomodoroState();
    setState(pom);  // Fix: Now compatible with PomodoroState type
    setIsRunning(pom.running);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const sendMessage = (type: string, payload?: any) => {
    chrome.runtime.sendMessage({ type, ...payload });
  };

  const handleMode = (mode: string) => {
    sendMessage('POMODORO_START', { mode });
  };

  const handleStartPause = () => {
    if (isRunning) {
      sendMessage('POMODORO_PAUSE');
    } else {
      sendMessage('POMODORO_START', { mode: state.mode });
    }
    setIsRunning(!isRunning);
  };

  const handleReset = () => {
    sendMessage('POMODORO_RESET');
    setIsRunning(false);
  };

  const openOptions = () => {
    chrome.runtime.openOptionsPage();
  };

  return (
    <div>
      <div className="mono">{timeLeft}</div>
      <div className="grid grid-cols-3">
        <button className={`btn ${state.mode === 'focus' ? 'btn-primary' : 'btn-muted'}`} onClick={() => handleMode('focus')}>
          Focus
        </button>
        <button className={`btn ${state.mode === 'short_break' ? 'btn-primary' : 'btn-muted'}`} onClick={() => handleMode('short_break')}>
          Short
        </button>
        <button className={`btn ${state.mode === 'long_break' ? 'btn-primary' : 'btn-muted'}`} onClick={() => handleMode('long_break')}>
          Long
        </button>
      </div>
      <div className="grid grid-cols-2">
        <button className="btn w-full" onClick={handleStartPause}>
          {isRunning ? 'Pause' : 'Start'}
        </button>
        <button className="btn btn-muted w-full" onClick={handleReset}>
          Reset
        </button>
      </div>
      <button className="btn btn-muted w-full" onClick={openOptions}>
        Open Options
      </button>
    </div>
  );
};

export default Popup;