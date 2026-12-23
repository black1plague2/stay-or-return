# Stay or Return

**See one student loan two ways before you sign it: if you get a job in the US, and if you go home.**

Many students borrow from a bank at home to pay for a master's degree in the US. Every calculator we found works out the monthly payment and stops there. It does not say what happens if the student has to go home and repay the loan from home pay.

Stay or Return puts both outcomes side by side. It also answers the question in between: **how many years of US work would it take before home pay can cover the rest?**

## The example student

A made up student takes a two year Electrical Engineering master's at Arizona State, with a home loan at 11.5 percent.

| If they stay in the US | If they go straight home |
|---|---|
| The loan is paid off by February 2035 | They are short by ₹67,420 a month at first |

This student needs **4 years** of US work before home pay covers every payment. US work permission after a degree is [usually up to one year, and up to three for some science and engineering degrees](https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/optional-practical-training-opt-for-f-1-students). Rules can change.

The answer moves with the figures. If the same student puts 40 percent of US pay to the loan, it takes 2 years.

## How it works

```mermaid
flowchart LR
    A[Pick a college and subject] --> B[GradBuddy gives real cost and US pay]
    C[Type the lender's offer and home pay] --> D[Month by month sums in your browser]
    B --> D
    D --> E[Stay]
    D --> F[Return]
    D --> G[Work some years, then return]
```

1. The page opens on the example, so there is something to see at once.
2. Pick from 2,040 US colleges. Only subjects with pay figures for that college are listed.
3. Type the lender's offer, the pay you expect at home and today's exchange rate.
4. Move the slider to see what is left of the loan after each year of US work.

## What is different

- **It looks past the monthly payment.** The same loan is set against US pay and against home pay.
- **It never guesses the exchange rate.** You set today's rate and how it might move.
- **It says where every figure comes from**, and when there is no answer.
- **It takes no side.** Staying is not shown as good, and going home is not shown as bad.
- **It asks for a second opinion.** One press asks GradBuddy the same question and links to its plan.

## Where the figures come from

| Figure | From |
|---|---|
| Course cost and US pay | [GradBuddy Plan API](https://plan.gradbuddy.io/docs), for that college and subject |
| Loan offer, home pay, exchange rate | You |
| US work permission | US Citizenship and Immigration Services |

Please know this about the US pay figures: they count graduates who received US federal aid, which most foreign students cannot get. They are from 2022, moved forward by GradBuddy. You can type your own figure over any of them.

## Run it

You need [Node.js](https://nodejs.org). There is nothing else to install.

1. Download or clone this repository.
2. In its folder, run `npm start`.
3. Open http://localhost:4173.

Run the tests with `npm test`. They use no network.

## Can the sums be trusted?

- Two cases were worked out by a separate route and match to the cent: [the hand check](docs/HAND_CHECK.md).
- The loan sums agree with GradBuddy's own answers for eight colleges.
- The idea had to pass a test, with its rule written first: [the kill test](docs/KILL_TEST.md).
- What the sums assume is written on the page and in [the plan](PLAN.md).

## Privacy

There are no accounts, and nothing is stored or tracked. The page never asks for a name. The college and subject go to GradBuddy when you pick them. Your loan figures go only when you press an Ask GradBuddy button.

## How AI was used

Garv chose the idea from a researched list and decides what is built and sent. Claude, an AI assistant by Anthropic, did the research and wrote the code, the tests, the page design and the first draft of the words. The app itself uses no AI: every answer is plain arithmetic you can check.

## Not financial advice

Stay or Return shows sums. It does not tell anyone what to choose.

Made by Garv Bansal for Cosmo Hacks 2026, College/University division.
