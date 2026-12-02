// Shared UI behaviour used by more than one tab.

// Tidy a number field as the user types: a decimal comma becomes a point,
// letters are dropped and a leading zero goes ("05" -> "5", ".5" -> "0.5").
// A malformed value such as "12.5.5" is left as typed so the Log button can
// point at it rather than silently turning it into another number.
export function wireNumFields(scope){
  (scope||document).querySelectorAll('.numfield').forEach(inp=>{
    inp.addEventListener('input', ()=>{
      let v = inp.value.replace(/,/g,'.').replace(/[^0-9.]/g,'');
      if(/^0[0-9]/.test(v)) v = v.replace(/^0+(?=\d)/,'');
      if(v.startsWith('.')) v = '0'+v;
      if(inp.value !== v) inp.value = v;
    });
  });
}

// The raw strings in a set card's rows. Weight is undefined for bodyweight rows.
export function rawSetRows(card){
  return Array.from(card.querySelectorAll('.setrow[data-set]')).map(row=>{
    const w = row.querySelector('.f-weight');
    return { reps: row.querySelector('.f-reps')?.value ?? "", weight: w ? w.value : undefined };
  });
}

// Show validation messages in a card's .form-error line and outline the
// fields at fault. errors: [{ row, field, message }] from readSets; `extra`
// is another element to outline.
export function showFormErrors(card, errors, extra){
  card.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  errors.forEach(e => {
    if(e.row == null) return;
    const el = card.querySelector(`.setrow[data-set="${e.row}"] .f-${e.field}`);
    if(el) el.classList.add('invalid');
  });
  if(extra) extra.classList.add('invalid');
  const box = card.querySelector('.form-error');
  if(box) box.textContent = errors.map(e => e.message).join(" ");
}

export async function copyToClipboard(text){
  try{ if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(text); return true; } }catch{}
  try{
    const ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.focus(); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    return true;
  }catch{ return false; }
}
