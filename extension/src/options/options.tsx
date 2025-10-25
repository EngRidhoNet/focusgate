import React, { useState, useEffect } from 'react';
import ScheduleGrid from './schedule-grid';
import { getStoredData, setStoredData } from '../lib/storage';

const Options: React.FC = () => {
  const [patterns, setPatterns] = useState<string[]>([]);
  const [newPattern, setNewPattern] = useState('');
  const [schedule, setSchedule] = useState<boolean[][]>(Array(7).fill(Array(48).fill(false)));

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const data = await getStoredData();
    setPatterns(data.blockedPatterns || []);
    setSchedule(data.globalSchedule || Array(7).fill(Array(48).fill(false)));
  };

  const addPattern = async () => {
    if (newPattern.trim()) {
      const updated = [...patterns, newPattern.trim()];
      setPatterns(updated);
      await setStoredData({ blockedPatterns: updated });
      setNewPattern('');
      chrome.runtime.sendMessage({ type: 'APPLY_RULES' });
    }
  };

  const removePattern = async (index: number) => {
    const updated = patterns.filter((_, i) => i !== index);
    setPatterns(updated);
    await setStoredData({ blockedPatterns: updated });
    chrome.runtime.sendMessage({ type: 'APPLY_RULES' });
  };

  const updateSchedule = async (newSchedule: boolean[][]) => {
    setSchedule(newSchedule);
    await setStoredData({ globalSchedule: newSchedule });
    chrome.runtime.sendMessage({ type: 'APPLY_RULES' });
  };

  const restoreSamples = async () => {
    const samples = ['*://*.youtube.com/*', '*://twitter.com/*', '*://*.reddit.com/*'];
    setPatterns(samples);
    await setStoredData({ blockedPatterns: samples });
    chrome.runtime.sendMessage({ type: 'APPLY_RULES' });
  };

  return (
    <div>
      <h1>FocusPay Options</h1>
      <p className="muted">Manage blocked patterns and global schedule.</p>

      <div className="card p-4 mb-4">
        <h2>Blocked Patterns</h2>
        <input
          value={newPattern}
          onChange={(e) => setNewPattern(e.target.value)}
          placeholder="*://*.example.com/*"
          className="w-full p-2 mb-2"
        />
        <button onClick={addPattern} className="btn btn-primary">Add Pattern</button>
        <ul className="mt-2">
          {patterns.map((pat, i) => (
            <li key={i} className="flex justify-between items-center p-2 border-b">
              <span>{pat}</span>
              <button onClick={() => removePattern(i)} className="btn btn-danger p-1">Remove</button>
            </li>
          ))}
        </ul>
        <button onClick={restoreSamples} className="btn btn-muted mt-2">Restore Samples</button>
      </div>

      <div className="card p-4">
        <h2>Schedule Grid</h2>
        <p className="muted mb-2">Click/drag to toggle blocks (columns: days Sun-Sat; rows: 30min slots)</p>
        <ScheduleGrid schedule={schedule} onUpdate={updateSchedule} />
      </div>
    </div>
  );
};

export default Options;