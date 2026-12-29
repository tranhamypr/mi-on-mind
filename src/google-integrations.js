// Public IDs only; never use OAuth or payment secrets here.
const GA_ID=/^G-[A-Z0-9]{4,20}$/;
const VERIFY=/^[A-Za-z0-9_-]{12,200}$/;
const checked=(raw,pattern)=>{const value=String(raw??'').trim();return {state:!value?'missing':pattern.test(value)?'configured':'invalid',value:pattern.test(value)?value:''}};
export function googleConfig(env){
 return {analytics:checked(env.GA4_MEASUREMENT_ID,GA_ID),searchConsole:checked(env.GOOGLE_SITE_VERIFICATION,VERIFY)};
}
export function googleHead(env,homepage=false){
 const {analytics,searchConsole}=googleConfig(env);
 // Validated alphanumeric identifiers only. The Google loader does not run before consent.
 return (homepage&&searchConsole.value?`<meta name="google-site-verification" content="${searchConsole.value}">`:'')+
 (analytics.value?`<link rel="stylesheet" href="/analytics.css?v=52"><script type="module" src="/analytics.js?v=52" data-mi-ga="${analytics.value}"></script>`:'');
}
export function googleIntegrationStatus(env,homeHTML=''){
 const {analytics,searchConsole}=googleConfig(env);
 const tag=!!analytics.value&&homeHTML.includes('data-mi-ga="'+analytics.value+'"')&&homeHTML.includes('src="/analytics.js?v=52"');
 const verification=!!searchConsole.value&&homeHTML.includes('name="google-site-verification" content="'+searchConsole.value+'"');
 return {analytics:{state:analytics.state,measurementId:analytics.value,tagPresent:tag,variable:'GA4_MEASUREMENT_ID'},searchConsole:{state:searchConsole.state,tagPresent:verification,variable:'GOOGLE_SITE_VERIFICATION'}};
}
