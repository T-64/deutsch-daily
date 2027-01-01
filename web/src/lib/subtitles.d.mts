interface Cue { start:number; end:number; text:string }
export interface Pair { start:number; end:number; de:string; zh:string }
export function parseTimedText(raw:string): Cue[];
export function pairCues(de:Cue[], translation:string): Pair[];
export function coalesceSentencePairs(pairs:Pair[]): Pair[];
export function youtubeId(raw:string): string;
export function safeHttpUrl(raw:string): string;
export function formatTime(s:number): string;
