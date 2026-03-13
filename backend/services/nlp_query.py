"""AEGIS v4 — NLP Admin Query Engine"""

import re
from typing import Dict, Any, List


class NLPQueryEngine:
    RISK_KEYWORDS = {
        'high risk': 'HIGH_RISK', 'high-risk': 'HIGH_RISK',
        'suspicious': 'SUSPICIOUS', 'low risk': 'LOW_RISK',
        'safe': 'SAFE', 'critical': 'HIGH_RISK', 'clean': 'SAFE'
    }

    def parse(self, query: str) -> Dict[str, Any]:
        q = query.lower().strip()
        filters = {
            "risk_levels": [], "event_types": [], "min_count": None,
            "min_cheat": None, "sort_by": "risk", "limit": 50, "raw_query": query
        }
        for keyword, level in self.RISK_KEYWORDS.items():
            if keyword in q and level not in filters["risk_levels"]:
                filters["risk_levels"].append(level)

        num_match = re.search(r'(?:more than|above|greater than|over|>)\s*(\d+)', q)
        if num_match:
            n = int(num_match.group(1))
            if any(k in q for k in ['cheat', 'probability', 'prob', '%']):
                filters["min_cheat"] = n
            else:
                filters["min_count"] = n

        if 'worst' in q or 'highest' in q or 'most' in q:
            filters["sort_by"] = "cheat_prob"
        elif 'recent' in q or 'latest' in q:
            filters["sort_by"] = "last_seen"

        return filters

    def execute(self, filters: Dict, students: List[Dict]) -> Dict[str, Any]:
        result = list(students)
        if filters.get("risk_levels"):
            result = [s for s in result if s.get('risk_level') in filters["risk_levels"]]
        if filters.get("min_cheat") is not None:
            result = [s for s in result if s.get('cheat_prob', 0) >= filters["min_cheat"]]

        sort_by = filters.get("sort_by", "risk")
        if sort_by == "cheat_prob":
            result.sort(key=lambda s: s.get('cheat_prob', 0), reverse=True)
        else:
            order = {"HIGH_RISK": 0, "SUSPICIOUS": 1, "LOW_RISK": 2, "SAFE": 3}
            result.sort(key=lambda s: order.get(s.get('risk_level', 'SAFE'), 4))

        result = result[:filters.get("limit", 50)]
        return {"students": result, "count": len(result), "filters": filters}
