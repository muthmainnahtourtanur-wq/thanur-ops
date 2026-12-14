import {json,bodyJSON,endpoint,sameOrigin} from '../../lib/common.js';
import {session,profiles} from '../../lib/auth.js';
import {readState,saveState} from '../../lib/store.js';
export const onRequestGet=endpoint(async c=>{const user=await session(c),data=await readState(c.env.DB);if(data.state)data.state.users=await profiles(c.env.DB);return json({...data,user});});
export const onRequestPost=endpoint(async c=>{sameOrigin(c.request);const user=await session(c),body=await bodyJSON(c.request);return json(await saveState(c.env.DB,body.state,body.baseRevision,body.mutationId,user,body.events));});
