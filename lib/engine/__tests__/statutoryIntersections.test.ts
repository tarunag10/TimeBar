import { describe, expect, it } from 'vitest';
import { calculate } from '../calculate';
import { generateIcsContent } from '@/lib/ics';

const facts = {
  act_or_omission_date:'2019-01-01', accrual_date:'2020-01-01',
  knowledge_date_known:true, knowledge_date:'2023-01-01',
  fraud_concealment:true, discovery_date:'2021-01-01',
};
describe('independent statutory interaction fixtures',()=>{
  it.each(['professional_negligence','latent_damage'] as const)('uses discovery not knowledge for established concealment: %s',claimType=>{
    const r=calculate({claimType,answers:{...facts,section32_ground:'deliberate_concealment'}});
    expect(r.primaryExpiryDate).toBe('2026-01-01');
    expect(r.adjustedExpiryDate).toBe('2027-01-01');
    expect(r.scenarioTimelines.find(s=>s.id==='calculated')?.expiryDate).toBe('2027-01-01');
    expect(r.explanationSteps.join(' ')).toContain('s.32(5)');
    const calendar = generateIcsContent({result:r,claimType});
    expect(calendar).toContain('DTSTART;VALUE=DATE:20270101');
    expect(calendar).toContain('s.32(1)(b)');
  });
  it.each([undefined,'fraud','mistake','unsure'])('withholds ambiguous and unmodeled grounds %s',section32_ground=>{
    const r=calculate({claimType:'professional_negligence',answers:{...facts,section32_ground}});
    expect(r.status).toBe('manual_review'); expect(r.adjustedExpiryDate).toBeUndefined(); expect(r.scenarioTimelines).toEqual([]);
    expect(generateIcsContent({result:r,claimType:'professional_negligence'})).toBeNull();
  });
  it('does not apply the 15-year longstop to qualifying concealment',()=>{
    const r=calculate({claimType:'professional_negligence',answers:{...facts,act_or_omission_date:'2000-01-01',section32_ground:'deliberate_concealment'}});
    expect(r.adjustedExpiryDate).toBe('2027-01-01');
  });
  it('missing discovery is manual review',()=>{
    expect(calculate({claimType:'simple_contract',answers:{accrual_date:'2020-01-01',fraud_concealment:true}}).status).toBe('manual_review');
  });
  it('deed disability extension is six, not twelve, years',()=>{
    const r=calculate({claimType:'deed_specialty',answers:{accrual_date:'2000-01-01',disability_at_accrual:true,disability_ceased_date:'2020-01-01'}});
    expect(r.adjustedExpiryDate).toBe('2026-01-01');
  });
  it('land disability extension is capped at thirty years',()=>{
    const r=calculate({claimType:'recovery_of_land',answers:{accrual_date:'2000-01-01',disability_at_accrual:true,disability_ceased_date:'2026-01-01'}});
    expect(r.adjustedExpiryDate).toBe('2030-01-01');
  });
  it('unconfirmed liquidated claim and acknowledgment give no deadline',()=>{
    const r=calculate({claimType:'simple_contract',answers:{accrual_date:'2020-01-01',acknowledgment:true,acknowledgment_date:'2021-01-01'}});
    expect(r.status).toBe('manual_review'); expect(r.primaryExpiryDate).toBeUndefined();
  });
  it('confirmed qualifying debt event after expiry cannot revive it',()=>{
    const r=calculate({claimType:'simple_contract',answers:{accrual_date:'2010-01-01',liquidated_claim_confirmed:true,acknowledgment:true,acknowledgment_date:'2020-01-01'}});
    expect(r.primaryExpiryDate).toBe('2016-01-01');expect(r.adjustedExpiryDate).toBeUndefined();
  });
  it('missing independent longstop date yields no numerical result',()=>{
    const r=calculate({claimType:'professional_negligence',answers:{accrual_date:'2020-01-01',knowledge_date_known:true,knowledge_date:'2024-01-01'}});
    expect(r.status).toBe('manual_review');expect(r.primaryExpiryDate).toBeUndefined();
  });
  it('mixed disability and fraud is manual review',()=>{
    expect(calculate({claimType:'simple_contract',answers:{accrual_date:'2020-01-01',disability_at_accrual:true,disability_ceased_date:'2021-01-01',fraud_concealment:true,discovery_date:'2022-01-01'}}).status).toBe('manual_review');
  });
});
