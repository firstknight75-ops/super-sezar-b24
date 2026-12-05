export const portfolioExample = {
  period_days: 28,
  budget: 1500000,
  objective: "expected",
  probabilities: {low:25,base:50,high:25},
  risk_limit: 0,
  compare_budgets: [500000,1000000,2000000],
  solver: "highs",
  resources: [
    {id:"رصيد عصير بغداد",capacity:300,free:120,margin:5000,source:"فرضية توضيحية لطلب بغداد ورصيدها"},
    {id:"سعة استقبال البصرة",capacity:240,source:"فرضية توضيحية للسعة خلال الفترة"},
  ],
  actions: [
    {id:"تحويل 180 كرتوناً إلى البصرة",kind:"transfer",group:"رحلة البصرة",cost:800000,
     base:2520000,low:1800000,high:2700000,use:{"رصيد عصير بغداد":180,"سعة استقبال البصرة":180},source:"فرضية توضيحية للنقل والطلب"},
    {id:"تحويل 100 كرتون إلى البصرة",kind:"transfer",group:"رحلة البصرة",cost:700000,
     base:1400000,low:1100000,high:1500000,use:{"رصيد عصير بغداد":100,"سعة استقبال البصرة":100},source:"فرضية توضيحية للنقل والطلب"},
    {id:"عرض جملة في بغداد",kind:"offer",cost:500000,base:1600000,low:1000000,high:2000000,
     use:{"رصيد عصير بغداد":150},source:"فرضية توضيحية للخصم والهدايا والتفعيل"},
  ],
};
