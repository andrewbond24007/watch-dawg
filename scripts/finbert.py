"""Scores news headlines with FinBERT (ProsusAI/finbert, a free model trained on financial news) for the Mood score.

Reads the week of saved stories (news-archive.json in the data folder), scores headlines it hasn't seen before and
saves [positive, negative, neutral] per headline in finbert.json. Runs inside the scheduled refresh after each pass.
"""
import json, os, re, sys, time

data = sys.argv[1] if len(sys.argv) > 1 else 'data-branch'
arch_p, out_p = os.path.join(data, 'news-archive.json'), os.path.join(data, 'finbert.json')

def norm(t):
    # must match norm() in lib/sentiment.mjs
    t = str(t or '').split('\n')[0].lower()
    t = re.sub(r'https?:\S+', '', t)
    t = re.sub(r'[^a-z0-9 ]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()[:90]

try:
    items = json.load(open(arch_p)).get('items', [])
except Exception as e:
    print('finbert: no archive', e); sys.exit(0)
try:
    cache = json.load(open(out_p)).get('s', {})
except Exception:
    cache = {}

heads = {}
for p in items:
    first = str(p.get('text', '')).split('\n')[0].strip()
    k = norm(first)
    if k and k not in heads: heads[k] = first[:300]
todo = [(k, t) for k, t in heads.items() if k not in cache]
print(f'finbert: {len(heads)} headlines, {len(todo)} new')

if todo:
    t0 = time.time()
    from transformers import AutoTokenizer, AutoModelForSequenceClassification
    import torch
    torch.set_num_threads(max(1, os.cpu_count() or 1))
    tok = AutoTokenizer.from_pretrained('ProsusAI/finbert')
    model = AutoModelForSequenceClassification.from_pretrained('ProsusAI/finbert').eval()
    labels = [model.config.id2label[i].lower() for i in range(3)]  # positive / negative / neutral, in the model's order
    order = [labels.index('positive'), labels.index('negative'), labels.index('neutral')]
    with torch.no_grad():
        for i in range(0, len(todo), 32):
            batch = todo[i:i + 32]
            enc = tok([t for _, t in batch], padding=True, truncation=True, max_length=96, return_tensors='pt')
            probs = torch.softmax(model(**enc).logits, dim=-1).tolist()
            for (k, _), pr in zip(batch, probs):
                cache[k] = [round(pr[j], 3) for j in order]
    print(f'finbert: scored {len(todo)} in {time.time() - t0:.0f}s')

# keep only headlines still in the archive (a week)
cache = {k: v for k, v in cache.items() if k in heads}
json.dump({'updated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'model': 'ProsusAI/finbert', 's': cache}, open(out_p, 'w'), separators=(',', ':'))
