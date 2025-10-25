import React, { useState } from 'react';

interface ScheduleGridProps {
  schedule: boolean[][];
  onUpdate: (newSchedule: boolean[][]) => void;
}

const ScheduleGrid: React.FC<ScheduleGridProps> = ({ schedule, onUpdate }) => {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const [dragging, setDragging] = useState(false);

  const toggleSlot = (day: number, slot: number) => {
    const newSchedule = schedule.map((d, di) => 
      di === day ? d.map((s, si) => si === slot ? !s : s) : d
    );
    onUpdate(newSchedule);
  };

  const handleMouseDown = (day: number, slot: number) => {
    setDragging(true);
    toggleSlot(day, slot);
  };

  const handleMouseEnter = (day: number, slot: number) => {
    if (dragging) toggleSlot(day, slot);
  };

  const handleMouseUp = () => {
    setDragging(false);
  };

  return (
    <div
      className="grid-schedule"
      onMouseDown={handleMouseDown as any}
      onMouseEnter={handleMouseEnter as any}
      onMouseUp={handleMouseUp}
    >
      {/* Header */}
      <div></div>
      {Array.from({ length: 24 }, (_, h) => (
        <div key={h}>{h % 12 || 12}{h >= 12 ? 'p' : 'a'}</div>
      ))}
      {Array.from({ length: 7 }, (day, d) => (
        <>
          <div className="font-bold">{days[d]}</div>
          {Array.from({ length: 48 }, (_, s) => (
            <div
              key={s}
              className={`slot ${schedule[d][s] ? 'blocked' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); handleMouseDown(d, s); }}
              onMouseEnter={(e) => handleMouseEnter(d, s)}
            />
          ))}
        </>
      ))}
    </div>
  );
};

export default ScheduleGrid;