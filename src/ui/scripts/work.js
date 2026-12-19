export const workScript = `
(() => {
  const $ = id => document.getElementById(id);
  const stages = {planned:'Planned',applied:'Applied',interview:'Interview',offer:'Offer',closed:'Closed'};
  const today = new Date().toISOString().slice(0,10);
  $('day').value = today; $('day').max = today;
  $('month').value = today.slice(0,7); $('month').max = today.slice(0,7);
  function message(text, error = false) { $('message').textContent = text; $('message').setAttribute('role', error ? 'alert' : 'status'); }
  async function api(path, method = 'GET', data) {
    const response = await fetch(path, {method, credentials:'same-origin', ...(data === undefined ? {} : {headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
    if (response.status === 401) { location.assign('/login'); throw new Error('Please sign in again.'); }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save. Try again.');
    return result;
  }
  function el(tag, text) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node; }
  function action(text, fn) { const b = el('button', text); b.type = 'button'; b.className = 'secondary'; b.onclick = () => run(b, fn); return b; }
  function time(minutes) { return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm'; }
  let requestId = 0;
  async function refresh() {
    const current = ++requestId;
    const data = await api('/api/work?month=' + encodeURIComponent($('month').value));
    if (current !== requestId) return;
    $('applications').replaceChildren(); $('days').replaceChildren();
    $('total').textContent = 'Reported this month: ' + time(data.totalMinutes);
    if (!data.applications.length) $('applications').append(el('li','No applications yet.'));
    for (const item of data.applications) {
      const li = el('li'); li.append(el('strong',item.role),el('span',item.employer));
      const label = el('label','Stage'); const select = el('select');
      for (const [value, name] of Object.entries(stages)) { const option=el('option',name); option.value=value; select.append(option); }
      select.value=item.status; label.append(select); li.append(label);
      li.append(action('Update stage',()=>api('/api/work/applications','PATCH',{id:item.id,status:select.value})));
      li.append(action('Delete application',()=>{ if (!confirm('Delete this application?')) return; return api('/api/work/applications','DELETE',{id:item.id}); }));
      $('applications').append(li);
    }
    if (!data.days.length) $('days').append(el('li','No time recorded for this month.'));
    for (const day of data.days) { const li=el('li',day.work_date+' · '+time(day.minutes)); li.append(action('Delete day',()=>{if (!confirm('Delete this daily total?')) return; return api('/api/work/hours','DELETE',{date:day.work_date});})); $('days').append(li); }
  }
  async function run(button, fn) { if (button.disabled) return; button.disabled=true; message('Saving…'); try { const result=await fn(); await refresh(); message(result ? 'Saved.' : 'No changes.'); } catch (error) { message(error.message,true); } finally { button.disabled=false; } }
  $('app-form').onsubmit = event => { event.preventDefault(); const form=event.currentTarget; run(form.querySelector('button'),async()=>{ const result=await api('/api/work/applications','POST',{employer:$('employer').value,role:$('role').value,status:$('stage').value}); form.reset(); return result; }); };
  $('hours-form').onsubmit = event => { event.preventDefault(); const form=event.currentTarget; run(form.querySelector('button'),async()=>{ const date=$('day').value; const result=await api('/api/work/hours','PUT',{date,minutes:Number($('hours').value)*60+Number($('minutes').value)}); $('month').value=date.slice(0,7); return result; }); };
  $('month').onchange = () => refresh().catch(error=>message(error.message,true));
  refresh().catch(error=>message(error.message,true));
})();`;
