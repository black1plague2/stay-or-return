# A second check

The Decimal calculation was written from the README and the hand check before opening the JavaScript. It reproduced both paper cases. The comparison uses the same seed for 2,400 made up home loans and checks 18,790 figures. The path checks cover only months when the full bill fits the US budget, since the hand check does not say who makes up a gap.

The baseline report lists all 36 differences over one unit or without a finite answer. All occur in 12 cases directed at small positive interest rates. The Python amounts agree with discounting each future payment. The JavaScript loses digits when it subtracts numbers close to one. When the denominator rounds to zero it produces an infinite payment and the later figures can be wrong as well.

Run `python scripts/second_check.py --output comparison.json` from the repository root. The report uses one unit in the loan currency and gives the case number and both values. A null JavaScript value in the baseline report means the answer was not finite.

The hand tests caught two other faults. With no current home wage, the page did not get the wage target even when the student set a share above zero. The home loan limit also ignored earlier extra payments before income fell. The corrected limit checks whether each month's budget covers the stated payment or would clear the rest of the balance.

The full offline suite passed with two earlier skips on saved answers with no plan. The second comparison found no differences over a unit. The published example figures stayed the same. No outside person has checked the work. A person must compare the assumptions and results with lender statements and rerun the tests on Windows.
