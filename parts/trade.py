"""Private quote calculations. No defaults for trade terms, no order submission."""
from decimal import Decimal as D
from dataclasses import dataclass

@dataclass(frozen=True)
class Quote:
    shop:str
    currency:str
    net_goods:D
    net_freight:D
    vat:D

def calculate(lines,country,policy,customer,freight,vat_rate):
    if not policy or not policy.get('approved') or not lines:raise ValueError('Missing terms')
    currency='DKK' if country=='DK' else 'EUR'
    rate=D(policy['rates'][currency])
    discount=D(customer['discount'])
    if not D(0)<=discount<1 or rate<=0:raise ValueError('Invalid rate')
    amount=D(0)
    for row,qty in lines:
        if type(qty)!=int or qty<1 or row['status']!=1:raise ValueError('Unavailable')
        base=D(row['approved_eur'])
        factor=D(policy['factors'][row['group']])
        if min(base,factor)<=0:raise ValueError('Invalid price')
        amount+=base*factor*rate*(1-discount)*qty
    cost=D(freight(lines,country,currency))
    tax=D(vat_rate(country,customer))
    if cost<0 or tax<0:raise ValueError('Invalid quote')
    return Quote('mejetaerskerdele',currency,amount,cost,(amount+cost)*tax)
