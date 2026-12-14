export const onRequest=()=>Response.json({error:'Endpoint API tidak ditemukan.'},{status:404,headers:{'Cache-Control':'no-store'}});
