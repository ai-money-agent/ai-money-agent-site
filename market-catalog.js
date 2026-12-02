/* Local Growth Market — edit only approved product data.
   Prices are integer US cents. No paid sales until launch approval.
   Do not put paid downloadable files, customer records or secrets in this public repository. */
window.LG_MARKET = {
  salesEnabled: false,
  physicalEnabled: false,
  whatsapp: "96171226625",
  categories: {digital:["تعليم","أدوات","ألعاب","أعمال وتسويق","كتب إلكترونية","قوالب وتصاميم"],physical:["الإلكترونيات والإكسسوارات","المنزل والمطبخ","الهدايا والمناسبات","الجمال والعناية الشخصية","الأزياء والإكسسوارات","الأطفال والألعاب","الرياضة واللياقة","المكتب والقرطاسية"]},
  products: [
    {id:"math6",type:"digital",category:"تعليم",name:"مفاتيح الرياضيات — الصف السادس",description:"مراجعة المنهج اللبناني باللغة العربية، شرح وتدريبات وإجابات.",search:"Grade 6 math PDF",priceCents:0,active:true,inStock:true,image:"/grade6_math_cover.jpg",details:"/math-grade6.html",freeLink:"/math_grade6_review.pdf",freeLabel:"تنزيل PDF"},
    {id:"math7",type:"digital",category:"تعليم",name:"Grade 7 Mathematics Review Pack",description:"مراجعة الرياضيات باللغة الإنجليزية للصف السابع.",search:"رياضيات صف سابع",priceCents:0,active:true,inStock:true,image:"/grade7_math_cover.jpg",details:"/math-grade7.html",freeLink:"/grade7_math_review_en.pdf",freeLabel:"تنزيل PDF"},
    {id:"teacher",type:"digital",category:"أدوات",name:"دفتر الأستاذ الذكي",description:"إدارة الحضور والعلامات والتقارير من المتصفح.",priceCents:0,active:true,inStock:true,image:"/teacher-desk-cover.jpg",freeLink:"/teacher-desk.html",freeLabel:"جرّب الأداة"},
    {id:"minfeena",type:"digital",category:"ألعاب",name:"مين فينا؟",description:"لعبة أسئلة وتحديات مجانية للأصدقاء.",priceCents:0,active:true,inStock:true,image:"/a_realistic_high_quality_cozy_indoor_photo_style.png",freeLink:"/min-feena.html",freeLabel:"العب الآن"},
    {id:"guide",type:"digital",category:"أعمال وتسويق",name:"Digital Product Launch Guide",description:"دليل إطلاق منتج رقمي بالعربية والإنجليزية.",search:"دليل المنتجات الرقمية",priceCents:0,active:true,inStock:true,image:"/file_00000000e32082108ff8574e3a1cc7f8.png",details:"/digital-product-guide.html",freeLink:"/global.html",freeLabel:"احصل على الدليل"}
    // Add approved physical and paid digital products here after verifying supplier, price and stock.
  ]
};