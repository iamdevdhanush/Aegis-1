"""
AEGIS v4 — AI Scoring Engine
Computes cheating probability, behavior risk, integrity confidence
"""

from typing import Dict, Any


class AIEngine:
    PENALTIES = {
        'TAB_SWITCH':               -10,
        'EXIT_FULLSCREEN':          -15,
        'COPY_ATTEMPT':             -15,
        'PASTE_ATTEMPT':            -10,
        'WINDOW_BLUR':              -8,
        'MULTIPLE_TABS':            -20,
        'PAGE_REFRESH':             -15,
        'KEYBOARD_SHORTCUT':        -10,
        'RIGHT_CLICK':              -5,
        'FACE_NOT_DETECTED':        -20,
        'MULTIPLE_FACE_DETECTED':   -25,
        'VOICE_DETECTED':           -10,
        'CAMERA_DISABLED':          -15,
        'MIC_DISABLED':             -10,
        'SCREEN_CAPTURE_ATTEMPT':   -25,
        'DEVTOOLS_OPEN':            -20,
        'OVERLAY_EXTENSION_DETECTED': -15,
        'BEHAVIOR_ANOMALY':         -12,
        'IDLE':                     -5,
        'WINDOW_RESIZE':            -8
    }

    def compute_scores(self, student: Dict[str, Any]) -> Dict[str, Any]:
        score      = student.get('integrity_score', 100)
        violations = student.get('violations', 0)

        # Apply penalty if this is a fresh update
        # (score is already stored; we just re-compute probability)
        score_loss        = max(0, 100 - score)
        violation_density = min(violations * 2, 40)

        raw = (score_loss * 0.40) + (violation_density * 0.20)
        cheating_probability = min(100, round(raw))
        behavior_risk_score  = min(100, round(violations * 3))

        risk_level = (
            'HIGH_RISK'  if score < 50  else
            'SUSPICIOUS' if score < 75  else
            'LOW_RISK'   if score < 90  else
            'SAFE'
        )

        return {
            'integrity_score':      score,
            'cheating_probability': cheating_probability,
            'behavior_risk_score':  behavior_risk_score,
            'integrity_confidence': max(0, 100 - cheating_probability),
            'risk_level':           risk_level
        }

    def apply_penalty(self, current_score: float, event_type: str) -> float:
        penalty = self.PENALTIES.get(event_type, -5)
        return max(0, current_score + penalty)

    def auto_flag(self, student: Dict) -> bool:
        return student.get('cheat_prob', 0) >= 60 and student.get('violations', 0) >= 3

    def detect_anomaly(self, recent_velocity: float, baseline_velocity: float) -> bool:
        if baseline_velocity <= 0:
            return False
        return abs(recent_velocity - baseline_velocity) > baseline_velocity * 2
