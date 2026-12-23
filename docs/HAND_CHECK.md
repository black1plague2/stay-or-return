# Two cases checked by hand

The app's sums were checked by a separate route that shares no code with it: the steps below, worked with exact decimals in `scripts/hand_check.py`. The same figures are in `tests/loan.test.js`.

## Case A: numbers that fit on paper
One year of study costing $10,000, borrowed at home at 100 to the dollar. 12 percent a year, repaid over 12 months, first payment right after the course. US pay $60,000, home pay 600,000, 20 percent of either goes to the loan. No rise in anything.

1. Borrowed: 10,000 x 100 = **1,000,000**.
2. Interest during the year: 12 percent of that = **120,000**. Owed: 1,120,000.
3. Interest is 1 percent a month. The level payment factor for 12 months at 1 percent is 0.0888488, so the payment is 1,120,000 x 0.0888488 = **99,510.64**.
4. **Stay:** 20 percent of 60,000 is $1,000 a month, which is 100,000. That is more than the payment, so it fits. After 11 payments of 100,000, what is left is 1,120,000 x 1.1156683 less 100,000 x 11.5668347 = 92,865.08. The last payment is that plus 1 percent, 93,793.73. In all: **1,193,793.73**.
5. **Return:** 20 percent of 600,000 is 10,000 a month. The gap is 99,510.64 less 10,000 = **89,510.64** every month.

App: the same to the cent.

## Case B: a real shape
Two years of study costing $50,000 and then 3 percent more. Borrowed at home at 90 to the dollar, and the student set the dollar to rise 5 percent a year. 11.5 percent over 15 years, first payment six months after the course. US pay $120,000 rising 3 percent, 30 percent to the loan. Then home after one year, on 1,500,000 rising 8 percent, 40 percent to the loan.

1. Year one: 50,000 x 90 = 4,500,000. Year two: 51,500 x 94.5 = 4,866,750. Borrowed: **9,366,750**.
2. Interest before the first payment: 4,500,000 x 11.5% x 2.5 years = 1,293,750, and 4,866,750 x 11.5% x 1.5 years = 839,514.38. Together **2,133,264.38**. Owed: 11,500,014.38.
3. Level payment over 180 months: **134,342.00**.
4. One year of US work has six payments in it, months 31 to 36. Each is $3,000 at that month's rate, from 306,268.82 up to 312,558.75. Left when the student lands: **10,276,045.62**.
5. Spread over the 174 months left: **121,612.14** a month. Home pay has had one rise, 1,620,000, and 40 percent of that is **54,000** a month. So one year is not enough.

App: the same to the cent.

## Against GradBuddy's own answers
For the eight colleges in the kill test where GradBuddy found a plan, the app's amount borrowed, first payment and total repaid agree with GradBuddy's "pay the minimum" plan. The checks allow $1, 5 cents and $5. They run with every test.
