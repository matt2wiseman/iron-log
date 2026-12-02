// Shared UI behaviour used by more than one tab.

// Strip a leading zero as the user types (so "05" becomes "5"), while still
// permitting "0.5" and an empty field.
export function wireNumFields(scope){
  (scope||document).querySelectorAll('.numfield').forEach(inp=>{
    inp.addEventListener('input', ()=>{
      let v = inp.value.replace(/[^0-9.]/g,'');
      if(/^0[0-9]/.test(v)) v = v.replace(/^0+/,'');
      if(v.startsWith('.')) v = '0'+v;
      const parts = v.split('.');
      if(parts.length>2) v = parts[0]+'.'+parts.slice(1).join('');
      if(inp.value !== v) inp.value = v;
    });
  });
}

export function readSetRows(card){
  return Array.from(card.querySelectorAll('.setrow[data-set]')).map(row=>({
    reps: parseFloat(row.querySelector('.f-reps')?.value) || 0,
    weight: parseFloat(row.querySelector('.f-weight')?.value) || 0,
  }));
}

export async function copyToClipboard(text){
  try{ if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(text); return true; } }catch{}
  try{
    const ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.focus(); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    return true;
  }catch{ return false; }
}
