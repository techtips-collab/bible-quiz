// ============================================================
//  बाइबल क्विज — सेटिङ फाइल
//  यहाँ आफ्नो Firebase project को config र चर्चको विवरण राख्नुहोस्।
//  (Firebase Console → Project settings → Your apps → Web app → Config)
// ============================================================

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxxxx"
};

export const CHURCH = {
  name: "रिभाइभल हार्भेस्ट चर्च",
  nameEn: "Revival Harvest Church Sutaiya Dang",
  address: "गढवा-४, सुतैया, देउखुरी, दाङ",
  pastor: "मान बहादुर बि.क.",
  logo: "logo.png",              // चर्चको लोगो (यही फोल्डरमा राख्नुहोस्)
  slogan: "परमेश्वरको वचन सिकौं, खेलौं र बढौं"
};

export const DEVELOPER = {
  name: "Gobinda Sunar",
  phone: "+9779809860090",
  photo: "developer.jpg"         // डेभलपरको फोटो (यही फोल्डरमा राख्नुहोस्)
};
