"""Independent Decimal arithmetic for the loan rules in README and HAND_CHECK."""

from __future__ import annotations

import argparse
import json
import random
import subprocess
from dataclasses import asdict, dataclass
from decimal import ROUND_HALF_UP, Decimal, getcontext
from functools import lru_cache
from pathlib import Path

getcontext().prec = 42
D = Decimal
MONTHS = 12
ZERO = D(0)
ONE = D(1)
SEED = 190127
COUNT = 2400


@dataclass(frozen=True)
class Case:
    yearly_cost: Decimal
    course_years: int
    cost_growth: Decimal
    exchange: Decimal
    exchange_growth: Decimal
    annual_interest: Decimal
    term_months: int
    grace_months: int
    us_pay: Decimal
    us_raise: Decimal
    us_share: Decimal
    home_pay: Decimal
    home_raise: Decimal
    home_share: Decimal
    work_years: int


def rate(c: Case, month: int) -> Decimal:
    return c.exchange * (ONE + c.exchange_growth) ** (D(month) / MONTHS)


@lru_cache(maxsize=8192)
def payment_factor(monthly_interest: Decimal, months: int) -> Decimal:
    # One unit paid each month is worth this much at the start of repayment.
    discount = ONE / (ONE + monthly_interest)
    return ONE / sum((discount ** month for month in range(1, months + 1)), ZERO)


def payment(balance: Decimal, annual_interest: Decimal, months: int) -> Decimal:
    if not balance or not months:
        return ZERO
    return balance * payment_factor(annual_interest / MONTHS, months)


def principal_and_interest(c: Case) -> tuple[Decimal, Decimal]:
    first_payment_boundary = c.course_years * MONTHS + c.grace_months
    borrowed = ZERO
    simple_interest = ZERO
    for year in range(c.course_years):
        draw = c.yearly_cost * (ONE + c.cost_growth) ** year * rate(c, year * MONTHS)
        borrowed += draw
        years_outstanding = D(first_payment_boundary - year * MONTHS) / MONTHS
        simple_interest += draw * c.annual_interest * years_outstanding
    return borrowed, simple_interest


def home_budget(c: Case, month_after_course: int) -> Decimal:
    completed_years = (month_after_course - 1) // MONTHS
    return c.home_pay * (ONE + c.home_raise) ** completed_years * c.home_share / MONTHS


def us_budget(c: Case, month_after_course: int) -> Decimal:
    completed_years = (month_after_course - 1) // MONTHS
    return (c.us_pay * (ONE + c.us_raise) ** completed_years * c.us_share / MONTHS
            * rate(c, c.course_years * MONTHS + month_after_course))


def covered_us_payments(c: Case, opening: Decimal, monthly_due: Decimal,
                        count: int) -> tuple[Decimal, Decimal] | None:
    """Check a path whose full scheduled bill is within the US loan budget."""
    balance, paid = opening, ZERO
    for nth_payment in range(1, count + 1):
        month = c.grace_months + nth_payment
        budget = us_budget(c, month)
        billed = balance * (ONE + c.annual_interest / MONTHS)
        if budget < min(billed, monthly_due):
            # The hand check does not say whether a shortfall is made up elsewhere.
            return None
        transfer = min(billed, budget)
        balance = billed - transfer
        paid += transfer
        if balance < D("1e-30"):
            return ZERO, paid
    return balance, paid


def reference(c: Case) -> dict[str, Decimal]:
    borrowed, interest = principal_and_interest(c)
    opening = borrowed + interest
    due = payment(opening, c.annual_interest, c.term_months)
    first_month = c.grace_months + 1
    result = {
        "borrowed": borrowed,
        "interest": interest,
        "first_due": due,
        "first_home_budget": home_budget(c, first_month),
        "first_home_gap": max(ZERO, due - home_budget(c, first_month)),
        "first_us_budget": us_budget(c, first_month),
        "first_us_gap": max(ZERO, due - us_budget(c, first_month)),
    }
    stay = covered_us_payments(c, opening, due, c.term_months)
    if stay is not None and stay[0] == ZERO:
        result["stay_total"] = stay[1]

    # The hand check describes respreading what is left over the unused term.
    months = min(c.term_months, c.work_years * MONTHS - c.grace_months)
    if months >= 0:
        worked = covered_us_payments(c, opening, due, months)
        if worked is not None:
            result["landing_balance"] = worked[0]
            result["landing_due"] = payment(worked[0], c.annual_interest, c.term_months - months)
    return result


def cases(seed: int, count: int):
    rng = random.Random(seed)

    def rate_percent(low: int, high: int) -> Decimal:
        return D(rng.randint(low, high)) / 100

    for index in range(count):
        interest = rate_percent(0, 26)
        if index % 200 == 0:
            # Tiny positive rates exercise the limit as interest approaches zero.
            interest = D("1e-12") if index % 400 == 0 else D("1e-16")
        yield Case(
            yearly_cost=D(rng.randint(2500, 85000)),
            course_years=rng.randint(1, 4),
            cost_growth=rate_percent(0, 12),
            exchange=D(rng.choice((1, 2, 9, 18, 90, 150, 1300))) + D(rng.randrange(100)) / 100,
            exchange_growth=rate_percent(-50, 20),
            annual_interest=interest,
            term_months=rng.choice((1, 6, 12, 18, 24, 36, 60, 120, 180, 240, 360)),
            grace_months=rng.choice((0, 1, 6, 12, 24, 36, 60)),
            us_pay=D(rng.randint(0, 250000)),
            us_raise=rate_percent(0, 12),
            us_share=rate_percent(0, 90),
            home_pay=D(rng.randint(0, 80000)) * (1, 20, 100)[index % 3],
            home_raise=rate_percent(0, 15),
            home_share=rate_percent(0, 90),
            work_years=rng.randint(0, 10),
        )


def check_hand_cases() -> None:
    a = Case(D(10000), 1, ZERO, D(100), ZERO, D(".12"), 12, 0,
             D(60000), ZERO, D(".20"), D(600000), ZERO, D(".20"), 1)
    b = Case(D(50000), 2, D(".03"), D(90), D(".05"), D(".115"), 180, 6,
             D(120000), D(".03"), D(".30"), D(1500000), D(".08"), D(".40"), 1)
    expected = [
        (a, {"borrowed": "1000000.00", "interest": "120000.00", "first_due": "99510.64",
             "first_home_gap": "89510.64", "stay_total": "1193793.73"}),
        (b, {"borrowed": "9366750.00", "interest": "2133264.38", "first_due": "134342.00",
             "first_us_budget": "306268.82", "landing_balance": "10276045.62",
             "landing_due": "121612.14"}),
    ]
    for case, fields in expected:
        actual = reference(case)
        for field, target in fields.items():
            # The written examples round half up for display.
            calculated = actual[field].quantize(D(".01"), rounding=ROUND_HALF_UP)
            if calculated != D(target):
                raise ValueError(f"hand check {field}: {calculated} differs from {target}")


def run(seed: int, count: int) -> dict:
    check_hand_cases()
    corpus = list(cases(seed, count))
    adapter = Path(__file__).resolve().with_suffix(".mjs")
    serialized = "\n".join(json.dumps(asdict(case), default=str) for case in corpus) + "\n"
    completed = subprocess.run(
        ["node", str(adapter)], input=serialized, capture_output=True,
        encoding="utf-8", check=True,
    )
    answers = completed.stdout.splitlines()
    if len(answers) != len(corpus):
        raise ValueError(f"JavaScript returned {len(answers)} rows for {count} inputs")

    report = {"seed": seed, "loans": count, "checks": {}, "differences": []}
    for index, (case, row) in enumerate(zip(corpus, answers, strict=True), start=1):
        fields = reference(case)
        observed = json.loads(row, parse_float=D, parse_int=D)
        for field, expected in fields.items():
            value = observed[field]
            report["checks"][field] = report["checks"].get(field, 0) + 1
            if value is None or abs(value - expected) > ONE:
                report["differences"].append({
                    "case": index, "field": field, "python": str(expected),
                    "javascript": str(value) if value is not None else None,
                })
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--count", type=int, default=COUNT)
    parser.add_argument("--output", type=Path, help="Write the JSON report here")
    parser.add_argument("--hand-only", action="store_true")
    args = parser.parse_args()
    if args.hand_only:
        check_hand_cases()
        print("Both published hand cases matched.")
        return 0
    if args.count < 1:
        parser.error("use at least one loan")
    report = run(args.seed, args.count)
    text = json.dumps(report, indent=2) + "\n"
    if args.output:
        args.output.write_text(text, encoding="utf-8")
    else:
        print(text, end="")
    return 1 if report["differences"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
