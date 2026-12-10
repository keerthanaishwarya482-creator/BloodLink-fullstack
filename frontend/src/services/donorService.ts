import { apiFetch, isApiConnected } from "./config";
import type { Coords } from "./locationService";
import { compatibleDonors, type BloodGroup } from "@/lib/blood";
export interface Donor { id:string; alias:string; bloodGroup:BloodGroup; approx:Coords|null; distanceKm:number|null; available:boolean; lastDonation?:string; matchRank?:number; matchReason?:string }
interface ApiDonor { id:string; name:string; bloodGroup:BloodGroup; availability:boolean; lastDonationDate:string|null }
export const donorService = {
 async findNearby(params:{near:Coords|null;recipient:BloodGroup|null;radiusKm:number}):Promise<Donor[]> {
  if (!isApiConnected()) return [];
  const q=new URLSearchParams({available:"true",limit:"50"}); if(params.recipient) q.set("recipientGroup",params.recipient);
  const result=await apiFetch<{donors:ApiDonor[]}>(`/donors?${q}`);
  const allowed=params.recipient?new Set(compatibleDonors(params.recipient)):null;
  return result.donors.filter(d=>!allowed||allowed.has(d.bloodGroup)).map((d,i)=>({id:d.id,alias:d.name,bloodGroup:d.bloodGroup,approx:null,distanceKm:null,available:d.availability,lastDonation:d.lastDonationDate??undefined,matchRank:i+1,matchReason:"eligible and available; location not collected by this API"}));
 },
 async countReady():Promise<number> { if(!isApiConnected())return 0; const r=await apiFetch<{pagination:{total:number}}>("/donors?available=true&limit=1"); return r.pagination.total; },
 async setAvailable(available:boolean):Promise<void> { await apiFetch("/donors/me",{method:"PATCH",body:JSON.stringify({availability:available})}); },
};
