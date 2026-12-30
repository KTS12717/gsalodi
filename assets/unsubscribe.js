/* Unsubscribes the visitor as soon as the page opens. The private code is removed from the address bar right away. */
(function(){
  var ENDPOINT = 'https://us-central1-gsalodi.cloudfunctions.net/unsubscribe';
  var token = new URLSearchParams(location.search).get('token') || '';
  var status = document.getElementById('unsub-status'), retry = document.getElementById('unsub-retry');
  try{ history.replaceState(null, '', location.pathname); }catch(e){}
  function say(t, failed){ status.textContent = t; retry.hidden = !failed; }
  function go(){
    say('Unsubscribing you…', false);
    fetch(ENDPOINT, { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:'token='+encodeURIComponent(token) }).then(function(r){
      if(r.ok) say('You have been unsubscribed from marketing emails from Golden State Automotive Group LLC. Note: You may still receive essential transactional messages regarding active orders or inquiries.', false);
      else if(r.status===400) say('This unsubscribe link is not valid. Please use the link in your most recent email, or email or call us and we will unsubscribe you.', false);
      else throw new Error(r.status);
    }).catch(function(){ say('We could not unsubscribe you just now. Please try again, or email or call us and we will do it for you.', true); });
  }
  retry.querySelector('button').addEventListener('click', go);
  if(token) go(); else say('Please open the unsubscribe link in one of our emails, or email or call us and we will unsubscribe you.', false);
})();
