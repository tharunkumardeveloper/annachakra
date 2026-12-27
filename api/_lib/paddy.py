"""
Common paddy only. Mandis file basmati and other premium rice under "Paddy(Common)", at nearly twice the price.

Two rules, fixed on 27 December 2026 before the rice price test was run again:
  1. rows whose variety is a premium type are dropped;
  2. many premium lots are filed as plain "Paddy" or "Other". So if what is left in a state still has a median more than
     15% above that season's support price for common paddy, the state has no clean price and the all-India one is used.
"""
import re

PREMIUM = re.compile(r"basmati|basumat|\b(1121|1509|1718|1401|1692|1847)\b|pus[ap]a|sugandh|sarvati|sharbati|^\s*d\.?\s*b\.?\s*$|dehradun|"
                     r"jeera|kala ?namak|dubr?a?raj|bhog\b|muthyalu|kaa?li ?moo?n?ch|organic|^\s*red\s*$|malnad|shriram|gobind", re.I)
# Support price of common paddy, Rs per quintal, by the year its marketing season starts (October to September)
MSP = {2020: 1868, 2021: 1940, 2022: 2040, 2023: 2183, 2024: 2300, 2025: 2369, 2026: 2441}
OVER = 1.15


def premium(variety):
    return bool(PREMIUM.search(str(variety or "")))


def ceiling(ym):
    """The highest believable median for common paddy in a month like '2026-05'."""
    year = int(ym[:4]) - (int(ym[5:7]) < 10)
    return OVER * MSP[min(max(year, min(MSP)), max(MSP))]


def believable(price, ym):
    return price <= ceiling(ym)
