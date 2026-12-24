// Prints the figures quoted in docs/RESULTS.md. No network. Run: node scripts/results.mjs
import {compare,calendar} from '../web/lib/loan.js';
import {money,shortMoney,percent} from '../web/lib/money.js';
const b={years:2,yearCost:54534,costRise:.033,covered:20000,loanCurrency:'home',rate:.115,termYears:15,graceMonths:6,fxToday:90,fxRise:0,usPay:138844,usRise:.03,usShare:.2,homePay:1500000,homeRise:.08,homeShare:.4};
const show=(n,o)=>{const cur=o?.loanCurrency==='usd'?'USD':'INR';const r=compare({...b,...o});const c=calendar(2027,r.stay.clearedMonth);console.log(n,'| borrowed',shortMoney(r.loan.borrowed,cur),shortMoney(r.loan.borrowedUsd),'| asks',money(r.loan.payment,o?.loanCurrency==='usd'?'USD':'INR'),'| stay',r.stay.clears,c.month,c.year,'| gap',money(r.goHome.firstShort?.gap??0,o?.loanCurrency==='usd'?'USD':'INR'),'short',r.goHome.shortMonths,'| home carries',shortMoney(r.homeCarries.amount,cur),percent(r.homeCarries.part,0),'| home pay needed',shortMoney(r.goHome.home?.payNeeded??0,'INR'),'| safe',r.safeAfterYears,'| left at 1,3,4:',[1,3,4].map(n=>shortMoney(r.byWorkYears[n].home?.balance??0,cur)).join(' '))};
show('example');show('dollar +3%',{fxRise:.03});show('30% US',{usShare:.3});show('40% US',{usShare:.4});show('usd loan +3%',{loanCurrency:'usd',fxRise:.03});
show('20% of home pay',{homeShare:.2});show('lender keeps payment',{keepPayment:true});
