import { useEffect, useState } from 'react';

// A single pending step. Seeking, editing and leaving a lesson cancel it.
export function usePlayback(end: number) {
    const [step, setStep] = useState(0);
    const [playing, play] = useState(false);
    const [speed, setSpeed] = useState(1);
    useEffect(() => {
        if (!playing || step >= end) return;
        const timer = window.setTimeout(() => {
            setStep(step + 1);
            if (step + 1 === end) play(false);
        }, 1600 / speed);
        return () => window.clearTimeout(timer);
    }, [playing, step, end, speed]);

    function go(index: number) {
        play(false);
        setStep(index);
    }
    return { step, playing, play, speed, setSpeed, go };
}
