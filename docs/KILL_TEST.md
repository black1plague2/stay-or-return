# Kill test

## Rule, fixed before the first call
Ten college and subject pairs that foreign students often pick, each as a master's degree. A pair **passes** when the API gives first year pay for that subject at that college:
- `school_major`: pay reported for that college's own graduates in that subject.
- `school_major_modeled`: the college teaches it but the public pay is hidden, so GradBuddy estimates it for that college. Counted as a pass and marked.

A pair **fails** on anything else: no pay, a US average, an average over all subjects, a different subject, or a default. It also fails when the API says the college does not offer the subject at master's level.

**More than three fails means stop.** The pairs were chosen from general knowledge of where foreign students go, before seeing any answer, and are not swapped afterwards.

| # | College | Subject | Code |
|---|---|---|---|
| 1 | Northeastern University | Computer Science | 11.07 |
| 2 | University of Texas at Dallas | Management Information Systems | 52.12 |
| 3 | Arizona State University | Electrical Engineering | 14.10 |
| 4 | University of Southern California | Computer Science | 11.07 |
| 5 | New York University | Management Sciences and Quantitative Methods (business analytics) | 52.13 |
| 6 | Purdue University | Mechanical Engineering | 14.19 |
| 7 | University at Buffalo | Industrial Engineering | 14.35 |
| 8 | Columbia University | Operations Research | 14.37 |
| 9 | Illinois Institute of Technology | Computer Science | 11.07 |
| 10 | Johns Hopkins University | Public Health | 51.22 |

## Result: passed, 23 Dec 2026
**Eight of ten pass. Two fail. The limit was three, so we build.**

| # | College | First year pay (projected to 2029) | Source label | Year one cost | Result |
|---|---|---|---|---|---|
| 1 | Northeastern, Computer Science | $124,745 | US average, not filed at this college | $57,491 | FAIL |
| 2 | UT Dallas, Management Information Systems | $101,458 | US average, not filed at this college | $54,114 | FAIL |
| 3 | Arizona State, Electrical Engineering | $138,844 | this college's graduates | $54,534 | pass |
| 4 | USC, Computer Science | $165,472 | this college's graduates | $105,552 | pass |
| 5 | NYU, Business analytics code | $219,944 | this college's graduates | $80,282 | pass |
| 6 | Purdue, Mechanical Engineering | $130,076 | this college's graduates | $49,575 | pass |
| 7 | Buffalo, Industrial Engineering | $99,765 | this college's graduates | $57,282 | pass |
| 8 | Columbia, Operations Research | $156,884 | estimate for this college | $87,541 | pass, marked |
| 9 | Illinois Tech, Computer Science | $114,560 | this college's graduates | $65,257 | pass |
| 10 | Johns Hopkins, Public Health | $87,063 | this college's graduates | $98,665 | pass |

Every raw answer, with the exact question sent, is in [`kill-test/`](kill-test). To ask again, run `node scripts/ask_ten_colleges.mjs --overwrite`. Without that word it refuses to touch the saved answers.

## What the test taught us
1. **Both fails are filing codes, not missing data.** Northeastern files its computing master's under "Computer and Information Sciences, General" (college figure $146,510). UT Dallas has college figures for the same general code and for "Information Science/Studies". The app must list only the subjects a college really files, so a student never lands on a US average by accident.
2. **Pay is old data moved forward.** The figures are from 2022 and GradBuddy projects them to 2029.
3. **The pay is not from foreign students.** It comes from the US College Scorecard, which counts graduates who received US federal aid. Most foreign students cannot get that aid. The app must say so.
4. **Some figures look high.** $219,944 for the NYU code may include people who were already well paid before the course. The student can type their own figure over it.
5. **A plan can be refused.** USC and Johns Hopkins came back as "no plan" at 11.5 percent over 15 years with half of pay going to the loan.
6. **GradBuddy adds simple interest, with first payment three months after the course.** Their figures match `borrowed + simple interest` exactly, which gives us a real answer to test our sums against.
7. **The browser can call the API directly**, so no server is needed.
