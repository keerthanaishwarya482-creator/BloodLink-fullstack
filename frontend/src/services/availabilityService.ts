import { apiFetch, isApiConnected } from "./config";
import { readStore, writeStore } from "./storage";
import { donorService } from "./donorService";
export type DayState="available"|"unavailable"; export type PreferredTime="morning"|"evening";
export interface Availability { days:Record<string,DayState>; preferred:PreferredTime[]; temporarilyUnavailable:boolean; savedAt:string|null }
const KEY="bl.availability"; const EMPTY:Availability={days:{},preferred:[],temporarilyUnavailable:false,savedAt:null};
export const availabilityService={
 get():Availability{return {...EMPTY,...readStore<Partial<Availability>>(KEY,{})};},
 async save(a:Omit<Availability,"savedAt">):Promise<Availability>{
  const next={...a,savedAt:new Date().toISOString()};
  // The API currently stores a donor's on/off availability, not per-day calendar preferences.
  if(isApiConnected()) await donorService.setAvailable(!a.temporarilyUnavailable&&Object.values(a.days).includes("available"));
  writeStore(KEY,next); return next;
 },
 async emergencyDates():Promise<string[]>{return [];},
 async appointments():Promise<Array<{id:string;date:string;place:string}>>{
  if(!isApiConnected())return [];
  const r=await apiFetch<{appointments:Array<{id:string;scheduledAt:string;location:string}>}>('/appointments');
  return r.appointments.map(a=>({id:a.id,date:a.scheduledAt,place:a.location}));
 },
 async requestAppointment(input:{requestId:string;scheduledAt:string;location:string;notes?:string}){
  return apiFetch<{appointment:{id:string;status:string;scheduledAt:string;location:string}}>("/appointments",{method:"POST",body:JSON.stringify(input)});
 },
};
