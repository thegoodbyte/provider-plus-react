import { retreatEmailLanguage } from './retreatEmailLanguage';
it('distinguishes placeholders from real preferences and normalizes legacy aliases', () => {
  expect(['Other', 'UNKNOWN', '', undefined].map(retreatEmailLanguage)).toEqual(['', '', '', '']);
  expect(['cs_CZ', 'čeština', 'pl-PL', 'eng', 'de-DE'].map(retreatEmailLanguage)).toEqual(['cz','cz','pl','en','de']);
});
