// Olympian shell: year/season stamp (additive)
(function(){var d=new Date(),m=d.getMonth(),s=['Winter','Winter','Spring','Spring','Spring','Summer','Summer','Summer','Autumn','Autumn','Autumn','Winter'][m];var e=document.querySelector('.olymp-nav .season');if(e)e.textContent='Year '+d.getFullYear()+' \u00b7 '+s;})();
