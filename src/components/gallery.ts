export const gallery=[
 "Miku • Hoan ca","Alya • Nháy mắt","Tokito • Hà trụ","Neko Hitori","Luffy • Mũ rơm","Sakura • Kim sắc",
 "Nơ đỏ","Gundam • Hộ vệ","Gojo • Kính đen","Nezuko • Cổ vũ","Gojo • Vô hạn","Miêu linh hai màu",
 "Tiểu hoa","Miku • Lam âm","Thỏ nâu","Bạch miêu","Nơ hồng","Mộng đào",
 "Tử Vân","Miêu Miêu","Gấu đỏ","Tinh cầu hồng","Nakano Nino","Nezuko • Kimono","Cừu bông","Chisa","Cánh cụt cơm nắm"
].map((name,i)=>({name,art:"chibi"+i,at:60*[0,2,6,9,1,12,15,18,24,30,36,45,50,60,70,80,90,100,8,16,3,110,28,42,5,65,13][i],lore:"Dị giới"})).sort((a,b)=>a.at-b.at);
export const accessible=(art:string, minutes:number,master:boolean)=>gallery.some(s=>s.art===art&&(master||minutes>=s.at));
