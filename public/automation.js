/** @module workcode/automation — a single leased view, no document mirror. */
function run({operation, input, state, runId}) {
  const now = Date.now();
  const views = (state?.views ?? []).filter(view=>view.until > now);
  const token = views.length === 1 ? views[0].token : null;
  const next = {views};
  if (token && state.request?.token === token && state.request.expires > now) next.request = state.request;
  if (token && state.response?.token === token && state.response.until > now) next.response = state.response;
  const reply = output => ({output,state:next});
  const inactive = {status:'inactive'};

  // Only workflow.run from the owning host instance may register or acknowledge.
  if (operation === 'register') {
    if (typeof input?.token !== 'string' || !input.token || input.token.length > 128) return reply(inactive);
    if (views.length && input.token !== token) return reply({status:'busy'});
    next.views = [{token:input.token,until:now+6000}];
    return reply({status:'ok',...next.views[0],request:next.request});
  }
  if (!token) return reply(inactive);
  if (operation === 'leave') {
    if (input?.token !== token) return reply(inactive);
    return {output:{status:'ok'},state:{views:[]}};
  }
  if (operation === 'ack') {
    if (input?.token !== token || !next.request || input.id !== next.request.id) return reply(inactive);
    next.response = {token,id:input.id,until:now+30000,output:{...input.result,token,id:input.id}};
    delete next.request;
    return reply({status:'ok'});
  }
  if (input === '') return reply({status:'ok',token});
  if (typeof input !== 'string' || input.length > 4096) return reply({status:'invalid'});
  let args;
  try { args = JSON.parse(input); } catch { return reply({status:'invalid'}); }
  if (args?.token !== token) return reply(inactive);
  if (operation === 'result') {
    if (next.response && next.response.id === args.id) return reply(next.response.output);
    return reply({status:next.request && next.request.id === args.id ? 'pending' : 'expired'});
  }
  if (!['read','search','selection','goto','edit','show_diff','undo','replace_all','format_json','diagnostics'].includes(operation)) return reply({status:'invalid'});
  if (next.request) return reply({status:'busy'});
  next.request = {operation,args,token,id:runId,expires:now+10000};
  return reply({awaitEditor:runId});
}
