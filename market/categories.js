// Shared canonical catalogue. Historical labels remain valid for existing activities.
export const CATEGORY_NAMES=["Música","Teatro","Gastronomía","Talleres","Entretenimiento","Artes y cultura","Deporte","Bienestar","Familia","Aire libre","Turismo","Ferias y mercados","Libros y literatura","Religión","Otros"];
const aliases={
"Música":["Concierto","Conciertos","Festival musical"],
"Teatro":["Artes escénicas","Danza","Musical","Comedia"],
"Gastronomía":["Café","Restaurantes","Comida","Degustación"],
"Talleres":["Taller","Cursos","Formación","Tecnología"],
"Entretenimiento":["Juegos","Karaoke","Magia","Recreación"],
"Artes y cultura":["Cultura","Arte","Artes plásticas","Exposición","Exposiciones","Cine","Museos","Teatro"],
"Deporte":["Deportes","Fitness"],
"Bienestar":["Yoga","Meditación","Salud"],
"Familia":["Familiar","Infantil"],
"Aire libre":["Naturaleza","Senderismo"],
"Turismo":["Tour","Tours","Visita guiada","Visitas guiadas","Excursión","Excursiones","Paseo","Paseos","Turismo cultural"],
"Ferias y mercados":["Feria","Ferias","Mercado","Mercados","Bazar","Bazares","Artesanía","Feria artesanal","Feria del libro"],
"Libros y literatura":["Libros","Literatura","Lectura","Feria del libro"],
"Religión":["Religioso","Religiosa","Religiones","Religión y espiritualidad"],
"Otros":["Otro"]
};
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function matchesCategory(selected,activity){return !selected||norm(selected)===norm(activity)||(aliases[selected]||[]).some(a=>norm(a)===norm(activity));}
export function canonicalCategory(value){return CATEGORY_NAMES.find(c=>norm(c)===norm(value))||CATEGORY_NAMES.find(c=>matchesCategory(c,value))||"Otros";}
export function categoryValues(value){return [...new Set([value,...(aliases[value]||[]),...[value,...(aliases[value]||[])].map(x=>x.toLowerCase())])];}
