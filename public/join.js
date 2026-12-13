// Q1 : lien de connexion du QR code. Le code est dans le fragment (#pin=…), jamais envoyé au serveur ni journalisé.
export const joinLink=(address,pin)=>address+'#pin='+encodeURIComponent(pin);
export const pinFromHash=hash=>{const m=/^#pin=(\d{6})$/.exec(hash||'');return m?m[1]:null;};
