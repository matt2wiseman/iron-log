// Client for the serverless WOD parser.
//
// parseWod resolves to { wod } or { error }; it never throws, and every error
// is a sentence that can be shown as is.

import { normalizeParsedWod } from "./engine/wod.js";

export const MAX_WOD_CHARS = 4000;   // the server rejects anything longer (413)

export async function parseWod(rawText, fetchImpl = globalThis.fetch){
  if(String(rawText).length > MAX_WOD_CHARS){
    return { error: `That's too long to read - ${MAX_WOD_CHARS.toLocaleString()} characters at most.` };
  }
  let response;
  try{
    response = await fetchImpl("api/parse-wod", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ rawText }),
    });
  }catch{
    return { error: "Couldn't reach the WOD reader. Check your connection." };
  }
  let body = null, parsedOk = true;
  try{ body = await response.json(); }catch{ parsedOk = false; }
  if(!response.ok){
    if(response.status === 413) return { error: `That's too long to read - ${MAX_WOD_CHARS.toLocaleString()} characters at most.` };
    const msg = body && typeof body.error === "string" && body.error.length < 200 ? body.error : null;
    return { error: msg || "The WOD reader isn't available right now." };
  }
  if(!parsedOk) return { error: "The WOD reader sent back something unreadable." };
  return normalizeParsedWod(body);
}
