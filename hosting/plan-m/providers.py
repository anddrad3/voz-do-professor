"""Fixed read-only API operations. No generation, publication, renewal, or database writes."""
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.error import HTTPError
from urllib.request import Request,build_opener
from credentials import read_vault,require
from gemini import switches
from reels import NoRedirect


def fetch(url, headers, size=262144):
    with build_opener(NoRedirect()).open(Request(url,headers=headers,method='GET'),timeout=20) as response:
        data=response.read(size+1)
        require(response.status==200 and 0<len(data)<=size)
        return data


def model_info(ai):
    require(switches(ai)['interactive'])
    model='models/'+ai['model']
    response=json.loads(fetch('https://generativelanguage.googleapis.com/v1beta/'+model,
                              {'x-goog-api-key':ai['key']}))
    require(response['name']==model and 'generateContent' in response['supportedGenerationMethods'])


def meta_read(ig,query,*,media_id=None):
    target=ig['userId'] if media_id is None else media_id
    require(re.fullmatch('[0-9]{1,40}',target))
    host='graph.facebook.com' if ig.get('mode')=='unified' else 'graph.instagram.com'
    return json.loads(fetch('https://'+host+'/v27.0/'+target+query,
                            {'Authorization':'Bearer '+ig['token']}))


def profile(ig):
    entry=meta_read(ig,'?fields=id,username,name,biography,profile_picture_url,followers_count,media_count')
    require(entry['id']==ig['userId'] and entry['username']=='voz.professor')
    fields='id,caption,permalink,timestamp,media_type,media_url,thumbnail_url,like_count,comments_count'
    feed=meta_read(ig,'/media?fields='+fields+'&limit=50')
    posts=feed['data']
    require(isinstance(posts,list) and all(re.fullmatch('[0-9]{1,40}',p['id']) for p in posts))
    return dict(profile=entry,posts=posts,hasMore=bool(feed.get('paging',{}).get('next')))


def preview_bytes(url):
    address=urlsplit(url)
    require(address.scheme=='https' and address.hostname and address.username is None and
            address.port in (None,443) and not re.search(r'[\s\\]',url) and
            address.hostname.endswith(('.cdninstagram.com','.fbcdn.net')))
    # No authorization headers are forwarded to the image host.
    image=fetch(url,{},8388608)
    require(image.startswith(b'\xff\xd8') and image.endswith(b'\xff\xd9'))
    return image


def check():
    directory=Path.cwd()
    require(directory.parent==Path.home().resolve()/'voz-professor-migracao' and
            re.fullmatch('cred-v[1-9][0-9]*',directory.name))
    private=read_vault(directory/'vault')
    failures=[]
    def step(name,action):
        try:
            result=action()
            print('OK',name,flush=True)
            return result
        except Exception as exc:
            failures.append(name)
            print('Failed',name,type(exc).__name__,exc.code if isinstance(exc,HTTPError) else '',flush=True)
    step('Gemini model metadata only',lambda:model_info(private['ai']))
    data=step('Meta profile and feed',lambda:profile(private['instagram']))
    if data:
        step('Avatar',lambda:preview_bytes(data['profile']['profile_picture_url']))
        post=next((p for p in data['posts'] if p['media_type']=='VIDEO'),None)
        if post:
            step('Reel cover',lambda:preview_bytes(post['thumbnail_url']))
        step('Publishing limit read',lambda:require(isinstance(meta_read(private['instagram'],
             '/content_publishing_limit?fields=config,quota_usage')['data'],list)))
    print('GET only. No content generation, publication, mail or jobs.')
    if failures:
        raise ValueError()
