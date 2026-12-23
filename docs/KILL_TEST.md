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
