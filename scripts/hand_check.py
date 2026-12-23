# Works out the two cases in docs/HAND_CHECK.md by a separate route: closed forms, exact decimals, no code shared with the app.
from decimal import Decimal as D, getcontext
getcontext().prec=40
# A
r=D('0.01'); owed=D(1120000); emi=owed*r/(1-(1+r)**-12); print('A emi',emi, 'factor', r/(1-(1+r)**-12))
g=(1+r)**11; b11=owed*g-D(100000)*((g-1)/r); print('A g',g,'after 11',b11,'last',b11*(1+r),'total',D(1100000)+b11*(1+r))
# B
d1=D(50000)*90; d2=D(51500)*D('94.5'); print('B parts',d1,d2,d1+d2)
i1=d1*D('.115')*D('2.5'); i2=d2*D('.115')*D('1.5'); print('int',i1,i2,i1+i2); owed=d1+d2+i1+i2
r=D('.115')/12; emi=owed*r/(1-(1+r)**-180); print('owed',owed,'emi',emi)
b=owed
for m in range(31,37):
    fx=D(90)*(D('1.05').ln()*D(m)/12).exp(); pay=D(120000)*D('.3')/12*fx; b=b*(1+r)-pay; print(m,round(fx,4),round(pay,2),round(b,2))
print('need',b*r/(1-(1+r)**-174),'have',D(1500000)*D('1.08')*D('.4')/12)
