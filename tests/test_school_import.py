import csv, importlib.util, json, sqlite3, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from extrair_escolas import FIELDS
spec=importlib.util.spec_from_file_location('school_import',Path(__file__).resolve().parents[1]/'scripts/import-schools.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class ImportTests(unittest.TestCase):
    def test_revalidates_active_and_names_and_keeps_only_public_fields(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);source=root/'schools.csv'
            base=dict.fromkeys(FIELDS,'')
            base.update(cnpj='00000001000100',nome_fantasia='Escola Teste',nome_exibicao='Escola Teste',origem_nome='nome_fantasia',situacao_cadastral='02',natureza_juridica='2062',uf='SP',municipio='Franca',versao_extrator='2.0.0')
            with source.open('w',newline='',encoding='utf-8-sig') as f:
                w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader();w.writerows([base,{**base,'cnpj':'00000002000100','situacao_cadastral':'08'},{**base,'cnpj':'00000003000100','nome_fantasia':'','razao_social':'Jose da Silva','natureza_juridica':'2135','nome_exibicao':'Jose da Silva','origem_nome':'razao_social'}])
            module.build(source,root/'schools.sqlite',root/'manifest.json')
            with sqlite3.connect(root/'schools.sqlite') as db:
                self.assertEqual(db.execute('SELECT name FROM schools').fetchall(),[('Escola Teste',)])
                columns={c[1] for c in db.execute('PRAGMA table_info(schools)')}
                self.assertFalse(columns & {'cnpj','razao_social','natureza_juridica'})
            db.close()
            report=json.loads((root/'manifest.json').read_text(encoding='utf-8'))
            self.assertEqual(report['inactiveExcluded'],1);self.assertEqual(report['unsafeNamesExcluded'],1)
            source.write_text('cnpj,nome_fantasia\n1,Teste\n',encoding='utf-8')
            with self.assertRaises(SystemExit): module.build(source,root/'old.sqlite')
if __name__=='__main__': unittest.main()
