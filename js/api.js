// Client for the serverless WOD parser.

export async function parseWodWithClaude(rawText){
  const response = await fetch("api/parse-wod", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({ rawText }),
  });
  if(!response.ok){
    let msg = "Request failed";
    try{ const e = await response.json(); if(e && e.error) msg = e.error; }catch{}
    throw new Error(msg);
  }
  return await response.json();
}
