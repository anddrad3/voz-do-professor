import importlib.util, unittest, tempfile, csv, io, zipfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('geo',Path(__file__).resolve().parents[1]/'scripts/geocode-schools.py')
geo=importlib.util.module_from_spec(spec);spec.loader.exec_module(geo)

class GeocodingTests(unittest.TestCase):
    def test_exact_address_and_ambiguity(self):
        self.assertEqual(geo.address_key('AV. DR. Júlio, 123 · Centro'),('AVENIDA DOUTOR JULIO','123'))
        self.assertIsNone(geo.address_key('Rua A, S/N · Centro'))
        self.assertIsNone(geo.close_points({(-20,-47),(-21,-47)}))
        self.assertIsNotNone(geo.close_points({(-20,-47),(-20.00001,-47)}))

    def test_census_join_rejects_wrong_number_city_and_quality(self):
        head=['COD_MUNICIPIO','NOM_TIPO_SEGLOGR','NOM_TITULO_SEGLOGR','NOM_SEGLOGR','NUM_ENDERECO','LATITUDE','LONGITUDE','NV_GEO_COORD','DSC_MODIFICADOR']
        rows=[['1','RUA','','ESCOLA','123','-20','-47','1'],['1','RUA','','ESCOLA','124','-21','-47','1'],['2','RUA','','ESCOLA','123','-21','-47','1'],['1','RUA','','ESCOLA','123','-21','-47','9']]
        content=io.StringIO();writer=csv.writer(content,delimiter=';');writer.writerows([head,*[r+[''] for r in rows]])
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'test.zip'
            with zipfile.ZipFile(p,'w') as z:z.writestr('census.csv',content.getvalue())
            found=geo.scan_zip(p,{'1':{'numbers':{'123'},'keys':{('RUA ESCOLA','123'):[7]}}})
            self.assertEqual(found,[(7,-20,-47)])

if __name__=='__main__':unittest.main()
