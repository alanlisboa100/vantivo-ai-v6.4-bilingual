#!/usr/bin/env python3
import sys
import os
import urllib.request
import json

def run_sql_via_management_api(project_ref, access_token, sql_query):
    url = f"https://api.supabase.com/v1/projects/{project_ref}/database/query"
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json"
    }
    data = json.dumps({"query": sql_query}).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req) as resp:
            result = resp.read().decode("utf-8")
            print("✅ Sucesso ao executar SQL no Supabase!")
            print(result)
            return True
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8")
        print(f"❌ Erro na API Supabase ({e.code}): {err_body}")
        return False
    except Exception as e:
        print(f"❌ Erro de conexão: {e}")
        return False

def main():
    schema_path = os.path.join(os.path.dirname(__file__), "supabase", "schema.sql")
    if not os.path.exists(schema_path):
        print(f"❌ Arquivo de schema não encontrado em {schema_path}")
        sys.exit(1)
        
    with open(schema_path, "r", encoding="utf-8") as f:
        sql_content = f.read()

    print("=== SUPABASE DIRECT DEPLOYER (BLACKCORE NATIVE) ===")
    
    project_ref = os.environ.get("SUPABASE_PROJECT_REF")
    access_token = os.environ.get("SUPABASE_ACCESS_TOKEN")
    
    if not project_ref or not access_token:
        if len(sys.argv) >= 3:
            project_ref = sys.argv[1]
            access_token = sys.argv[2]
            
    if project_ref and access_token:
        print(f"Subindo schema.sql para o projeto: {project_ref}...")
        success = run_sql_via_management_api(project_ref, access_token, sql_query=sql_content)
        if success:
            sys.exit(0)
        else:
            sys.exit(1)
    else:
        print("Uso do script:")
        print("  python3 deploy_to_supabase.py <PROJECT_REF> <SUPABASE_ACCESS_TOKEN>")

if __name__ == "__main__":
    main()
