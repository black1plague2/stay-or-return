# Figures we quote

The readme, the entry text and the video take their numbers from here. The first table is printed by `node scripts/results.mjs`, with no network. If a figure changes, change it everywhere.

## The example student (made up)
Electrical Engineering master's at Arizona State University Campus Immersion, two years. $20,000 already saved. A home bank offers 11.5 percent over 15 years, first payment six months after the course. 90 rupees to the dollar, which is not today's rate. Home pay of ₹15,00,000 a year rising 8 percent. They put 20 percent of US pay, or 40 percent of home pay, to the loan.

| Figure | Value |
|---|---|
| First year cost, from GradBuddy | $54,534 |
| First year US pay, from GradBuddy | $138,844 |
| Borrowed | $90.9K, or ₹81.8 lakh |
| The lender asks each month | ₹1,17,420 |
| **Stay** | paid off by February 2035 |
| **Return** | short by ₹67,420 a month at first, and short in 138 of 180 months |
| Home pay needed to cover the first payment | ₹35.2 lakh a year |
| Home pay alone can cover | ₹34.8 lakh, 43 percent of the loan |
| **US work needed before home pay covers every payment** | **4 years** |

The four years belong to this student, not to everyone:

| Change one thing | US work needed |
|---|---|
| Put 30 percent of US pay to the loan | 3 years |
| Put 40 percent of US pay to the loan | 2 years |
| Put only 20 percent of home pay to the loan | 5 years |
| The lender keeps the same monthly payment after the student goes home | 6 years, by repaying all of it in the US |
| The dollar costs 3 percent more each year | still 4 years |
| The same, but the loan is in dollars | still 4 years, and going straight home is now short in all 180 months |

## GradBuddy's own answer, asked live on 23 Dec 2026
- Staying. The loan was paid off by 2034. GradBuddy counts the first payment earlier, so its year is slightly sooner.
- Going home. The payments were more than the budget.
- These notes record the live check. The saved answers in the project are from the earlier ten college check.

## US work permission
Usually up to 12 months after a degree, and up to 24 more for some science and engineering degrees. Source: [USCIS](https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students), read on 24 Dec 2026. Read it again before recording. The name of this permission is OPT.

**A proposal to watch:** on 8 Oct 2026 the US Department of Homeland Security [proposed fees](https://www.federalregister.gov/documents/2026/10/08/2026-20660/optional-practical-training-fees) of $70,000 for a first OPT and $30,000 for any later one, charged to the college, which may pass it on. Comments closed on 9 Nov 2026. It was still listed as a proposal on 24 Dec 2026. Our sums do not include it.

## Other tools, opened on 24 Dec 2026
- [Credit Compass](https://creditcompass-black.vercel.app/blog/us-ms-still-worth-it-roi-2026): an article with one example of going back to India. Its calculator, as described on its page, sets a payment against income.
- [GradPilot](https://gradpilot.com/news/us-masters-loan-return-home-scenario): an article with one example of a loan repaid from home. No calculator.
- [GyanDhan](https://www.gyandhan.com/estimate-future-earnings): a calculator that compares savings in India and abroad, using averages for groups of colleges. Its result did not load for us.
- None of the three says it works out the years of US work needed, for a chosen college and subject. IMFS has a calculator too, which we did not open.

## Checks
- 52 tests in one offline process. 50 pass. Two are skipped because the saved GradBuddy answers have no plan for those colleges.
- An independent Python Decimal calculation agreed with both paper cases. It compared 18,790 figures on 2,400 made up home loans using seed 190127. The original JavaScript had 36 differences over one unit or without a finite answer. After the fix there were none at that threshold. [Every original difference](../scripts/second_check_baseline.json) · [How to rerun the check](log/A-second-check.md)
- Hand tests cover no interest, a budget that cannot reduce the debt, zero wages, a single payment, a grace period longer than study, yen, a currency losing half its value, and work beyond the usual permission or calculator search. They also check tiny positive rates and what home pay can cover after paying ahead.
- No person outside the project has checked these sums. Windows and actual lender statements remain unchecked.
- The family sheet uses the same figures as the page. Checked the example, a dollar loan, no loan, no answer within ten years and zero years.
- Two cases worked out by a separate route match to the cent.
- The loan sums agree with GradBuddy's saved answers for the eight colleges where it found a plan.
- Kill test: 8 of 10 college and subject pairs had pay figures for that college.
- 2,040 US colleges in the search.
