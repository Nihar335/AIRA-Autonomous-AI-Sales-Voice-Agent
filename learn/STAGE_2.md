# Stage 2: RAG (the agent's knowledge, with no guessing)

## What this stage does (1 line)
Before the agent answers, `rag.py` finds the 1-3 most relevant paragraphs in our company documents and hands them to the LLM with their **source**, so the agent answers from facts, not imagination.

## Why we need it
An LLM knows general things, but it has never seen Aira AI's prices or refund policy. If you ask it, it will confidently make something up (**hallucination**). For a sales agent, a made-up price is a legal and trust problem.

**RAG = Retrieval-Augmented Generation:** first *retrieve* the facts, then let the LLM *generate* an answer using them.

## The 4 steps (all in `rag.py`)

**1. Chunk** (`load_chunks`): we cut each `.md` file at every `## ` heading. One section = one chunk, for example `03_faq.md > Is my data safe?`. Why sections, not fixed 500-character pieces? Our documents are already organised by topic, so a section is one complete idea, and its heading becomes a readable **source label**. We now have 23 chunks.

**2. Embed** (`_gemini_embed`): an *embedding* turns text into a long list of numbers (a vector, about 768-3072 numbers) that captures its **meaning**. "How much does it cost?" and "What are your prices?" share almost no words but get very similar vectors. Gemini's embeddings are **multilingual**, so a Hindi or Kannada question can match an English document.
- We use `task_type="RETRIEVAL_DOCUMENT"` for chunks and `"RETRIEVAL_QUERY"` for questions. The model is tuned for this question-to-answer matching.

**3. Store** (`_load_or_build_vectors`): embedding costs an API call, so we do it **once** and save vectors in `data/rag_index.json`. A *fingerprint* (MD5 hash of all chunk text) tells us whether documents changed. If you edit the pricing file, the index rebuilds automatically on next start.

**4. Search** (`search`): embed the question, then compute **cosine similarity** with every chunk:
```python
scores = self.vectors @ q     # one line = compare with all chunks at once
```
We made every vector length 1, so the dot product (`@`) is the cosine similarity: 1.0 = same meaning, 0 = unrelated. We take the top 3.

## The anti-hallucination trick: a minimum score
```python
if scores[i] >= min_score   # drop weak matches
```
If nothing passes the threshold, the agent gets `NO RELEVANT COMPANY INFORMATION FOUND.` In Stage 3 the agent is told: in that case, say you will check with the team (or hand off to a human). **Never guess.** Test result:
```
Q: What is the capital of France?
   (nothing relevant -> agent will not guess)
```

## Offline backup: keyword search (TF-IDF)
If there is no Gemini key or the internet fails, `KeywordIndex` takes over. It matches **words**, not meaning:
- **TF** (term frequency): how often a word appears in the chunk.
- **IDF** (inverse document frequency): rare words (`refund`) count more than common ones.
- **Stopwords** (`the`, `what`, `is`) are ignored completely.
Weakness: it does not understand meaning or Hindi. That is why embeddings are the main mode. **Two layers of fallback** (LLM in Stage 1, search here) is a good point to make about reliability.

## Try it
```
.venv\Scripts\python rag.py
```
Without a key it runs in `keyword` mode. With `GEMINI_API_KEY` in `.env` it says `search mode = embeddings`, and the Hinglish question should match better.

## Likely CEO questions
- **"Why not put all documents in the prompt?"** Fine for 4 files, not for 4,000. Every token costs money and adds latency. RAG sends only the 3 relevant chunks, so cost stays the same as the knowledge base grows.
- **"Why not fine-tune the model?"** Fine-tuning is slow and costly, and prices change weekly. With RAG, a business user edits a document and the agent knows it on the next call. Fine-tuning teaches *style*; RAG gives *facts*.
- **"Where is your vector database?"** For 23 chunks, a NumPy array in memory is fastest and simplest. For 1 lakh users and large knowledge bases: **pgvector** (Postgres), Qdrant or Pinecone, with one index per client. The `search()` function signature stays the same; only its inside changes.
- **"How do you know the answer is grounded?"** Every chunk carries a `source`, and the dashboard (Stage 6) will show which document each answer came from.
- **"How do you pick the threshold?"** By testing real questions. In production: log questions that found nothing, and use them to see which documents are missing.
