import { apiFetch, isApiConnected } from "./config";
export type NotifyPermission="default"|"granted"|"denied"|"unsupported";
export interface InAppNotification { id:string; type:string; title:string; message:string; resourceType?:string|null; resourceId?:string|null; readAt:string|null; createdAt:string }
export const notificationService={
 permission():NotifyPermission { if(typeof window==="undefined"||!("Notification" in window))return "unsupported";return Notification.permission; },
 async request():Promise<NotifyPermission>{if(!("Notification" in window))return "unsupported";return Notification.requestPermission();},
 notify(title:string,body:string):void {if(this.permission()!=="granted")return;try{new Notification(title,{body,icon:"/favicon.svg",tag:"bloodlink"});}catch{/* browser notification unsupported */}},
 async list():Promise<InAppNotification[]>{if(!isApiConnected())return [];const r=await apiFetch<{notifications:InAppNotification[]}>('/notifications');return r.notifications;},
 async markRead(id:string):Promise<void>{await apiFetch(`/notifications/${encodeURIComponent(id)}/read`,{method:'PATCH'});},
 async markAllRead():Promise<void>{await apiFetch('/notifications/read-all',{method:'PATCH'});},
 async subscribePush():Promise<PushSubscription|null>{const key=import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string|undefined;if(!key||!("serviceWorker" in navigator))return null;const reg=await navigator.serviceWorker.getRegistration();if(!reg)return null;return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});},
};
