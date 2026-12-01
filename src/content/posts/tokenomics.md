---
title: Tokenomics
description: My thoughts on the future of the inference market
pubDate: 2026-11-21
draft: false
tags:
  - AI
  - Economics
---
## Introduction

**TL;DR - I think an efficient market for AI inference looks radically different than what we have today. I believe we should be looking to the crude oil and electricity markets for inspiration.**

I recently started a new job at [Particle AI](https://particle.ai), working on inference for open source LLMs. I've written about open source models in the past [here](https://archandas.com/blog/open-source-models/), and I'm excited for the opportunity to work with them closely. While my background is in computer science, I enjoy reading and thinking about the economics of AI. It's a fundamentally new kind of technology, and there's still quite a bit left to figure out about what the economy will look like as AI takes a central role in all kinds of productivity.

There are many, many things worth writing about the economy in the AI age, but something I have been pondering a lot recently is what a well-designed market for LLM inference would look like, and what well-designed even means in this context. I'm going to start by walking through LLM inference from a high level, so if you're already familiar with LLMs, I would skip ahead.

## A rough overview of LLM inference

If you're reading this, you've probably encountered ChatGPT, one of the world's most widely used large language models (LLM). An LLM is nothing more than a set of numbers called *model weights* that, when multiplied and contorted (abstracting away some detail here), generates an answers to your questions. The model weights of a frontier-level LLM take up terabytes of storage space, so the number of calculations required to generate even one letter of the answer is immense. This process of running the calculations to generate an answer, given a question as input, is called **inference**. (To my parents: my job at work is to help make LLM inference run faster).

**I am going to be focusing on the market for open-weight model inference, because it is a) what I work on and b) what I find more interesting.**

### How do you sell inference, exactly?

The unit of LLM inference is the *token*. A token is the output of one forward pass of the LLM, and [usually corresponds to a part of a word](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens). For example, the introduction to this blog post is around 206 tokens.

When you sell LLM inference, you usually sell it by units of tokens. There is a separate rate for input and output tokens (input is cheaper).![](/images/blog/tokenomics/9486b585709069e18606.png)
*A price for [Deepseek-V4.1-Flash-1017](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1017) as of the writing of this document. Note how the input tokens are cheaper.*

Under the above pricing, if you ask this model a question consisting of 500 tokens, and it returns an answer of 1000 tokens, the price of that inference would be \$0.00518. If this seems really cheap, it is! [LLM inference has gotten significantly cheaper over the past few years](https://hai.stanford.edu/ai-index/2025-ai-index-report/research-and-development) - [GPT-4, OpenAI's model from 2023](https://openai.com/index/gpt-4-research/), cost \$30/60 per 1M, which would make the cost of the turn 14.5x more expensive at \$0.07! Note that GPT-4 is also significantly worse, in terms of model intelligence, than the cheap models are today.

![](/images/blog/tokenomics/c295a316bac649309584.png)
*The falling cost of AI inference (credit: Stanford HAI)*

This efficiency improvement has unlocked new workloads using LLMs - engineers using coding agents routinely send in requests with hundreds of thousands of input and output tokens, something that would not have been economically practical under the pricing of a couple years ago. Thus, even though the price of inference per token has drastically decreased, the total revenue of LLM inference has skyrocketed since 2023 as people are consuming exponentially more tokens every day.

## The token market

Now that we have a baseline of what's going on with respect to LLM inference, let's start digging into the market for open-weight LLMs. We'll start by outlining the different actors involved in the market. I'm leaving out several other parts of the LLM stack (data companies, closed-weight frontier labs, GPU providers, data centers, etc) to simplify things down to a two-sided market.

## Inference providers

Given an open-weight model, anybody with enough GPUs can choose to host the model and sell access by the token. These entities are called inference providers.

Frontier open-weight models are large enough that you cannot host them efficiently on any sort of consumer hardware, so you need to own or lease expensive clusters worth millions. There are benefits to scale, in inference: [running more requests on the same compute, at the same time, is generally more efficient](https://www.usenix.org/conference/osdi24/presentation/agrawal) than running fewer requests across more compute (in economics language, diminishing marginal cost per token).

Running inference efficiently at scale takes some work - an unoptimized inference setup will end up costing an inference provider more than they bring in per token, at prevailing market prices. Inference providers need to raise a lot of money (whether through debt or venture capital) to finance the GPUs required to run inference. The goal of the inference provider is to sell tokens for the highest net profit possible:

$$
\text{profit} = \text{revenue from tokens} - \text{cost of compute}
$$

Simple enough...

Model training labs that release open-weight models are usually also inference providers for their own models, and oftentimes run the "best" inference (high profit margins due to optimizations).

### Token consumers

![](/images/blog/tokenomics/8cffcf5d4b7f1af76534.png)
*The shift in dominant token categories over time, per Openrouter's 2025 report*

[The profile of token consumption over time has shifted rapidly](https://openrouter.ai/state-of-ai/), and will probably continue to do so. In my (possibly biased) view, the dominant use of tokens in the future will come from agents. Agents consume massive amounts of tokens, far more than one could reasonably use in a regular chat session in ChatGPT. Currently, the largest market for agents by far is coding - software engineers use coding agents to create and maintain massive codebases, in some cases consuming billions of tokens a week. We'll focus on agents and their users here as the primary consumers of tokens.

I expect agents to eventually permeate almost every field of knowledge work in the future, and then some. Products like Claude Cowork and ChatGPT Work are already taking hold in financial and administrative workflows, and one can reasonably expect the demand here to increase.

Consider a simplified demand model: each consumer is completing some task with an agent. They can pick between many different models to power their agent. Some of the models will not be able to reliably complete the task, and some will. A rational consumer in this scenario would pick the cheapest model that can reliably complete their task - there's no point in using a superpowered, expensive model to complete a simple task.

In reality, the situation is more complex - for example, in the domain of coding agents, it could be that more powerful models are less likely to write bugs, but the engineer does not know at what model capability level their agents will stop writing bugs. Thus, in this case it might be rational to use an overpowered model to minimize the possibility of costly bugs, even when a cheaper, weaker model would have worked.

Given a particular model, the consumer may also care about other features of the inference process. For example, an agent that you can interact with through voice must have quick responses to feel natural. In this case, the consumer may pay a premium for inference that is able to start generating answers quickly. This metric is known as TTFT, or **T**ime **T**o **F**irst **T**oken. On the other hand, consumers using agents to perform routine overnight work may not care at all about the interactivity of responses, and thus they would place a low value on TTFT. Other similar factors include [interactive TPS](https://artificialanalysis.ai/leaderboards/models) (tokens per second, measuring how quickly full responses are generated) and uptime (how reliable is the inference service). Different consumers have different requirements for these factors. Generally, these metrics are assigned to inference providers.

On TPS and TTFT specifically, it's important to note that inference providers can generally set these to whatever they want within a specific range, for a cost. If you give each request its own full GPU node, you can achieve extremely fast TTFT and TPS, but you would sacrifice the ability to run as many requests at once on your compute. Thus, it costs more for an inference provider to serve a model at a faster speed. This is made clear by offerings like [Baseten's Fast mode](https://www.baseten.co/blog/introducing-glm-52-fast), where you can buy extremely fast tokens for a significantly higher price.

# An efficient market

Now that we've broken down the different players in the open-weight inference market, let's walk through what a hypothetical efficient market could look like. First, we'll recap all of the assumptions:

1. Model training companies release open-weight models for free.
2. Token consumers, for any particular workload, have some thresholds for intelligence, speed, and uptime, and they will take the lowest possible price for tokens that meet their thresholds. We'll call these (intelligence, speed, uptime, etc.) **factors**.
3. A consumer's workload generates some utility, and they will buy tokens and run that workload as long as the price of the workload's tokens does not exceed the utility they receive from that workload.
4. Inference providers pay for compute, and then can run some finite amount of inference using that compute. Better inference providers can offer more tokens at better factors through the power of good engineering.

We can use this to define a simple two-sided marketplace:

1. Consumers post demand - the specific model they want, at some specified thresholds for TPS, TTFT, and uptime
2. Inference providers bid to fill that demand, competing to offer the lowest price
3. The marketplace matches buyers and sellers in real-time

In practice, this wouldn't work at all. It would not be practical for your coding agent to place a live bid on a marketplace every time you need a Python script, and inference providers usually just offer a couple tiers of service for TPS, TTFT, and uptime. In addition, there are probably too many different combinations of (Model, TPS, TTFT, uptime, security guarantees, location, etc) to provide liquidity for every single configuration that a customer might demand.

Thankfully, many of these problems are not new! Two existing markets that could have relevant lessons for inference are for crude oil and electricity.

# Crude oil markets

![](/images/blog/tokenomics/ae81662c1a4dfa741dea.png)
*Cushing, Oklahoma, the home of WTI crude oil*

Not all tokens are created equal. A token from a smarter model will be worth more than a token from a dumber model. A fast token is worth more than a slow token. A token with better security guarantees, with inference hosted in the US, is worth more than an insecure token coming from China. Tokens are extremely heterogenous, and not fungible.

Crude oil is also heterogenous! Oil drilled from different parts of the world have different qualities, such as:

1. Heavy vs. light - the density of the crude
2. Sour vs. sweet - the sulfur content of the crude
3. TAN count - the corrosivity of the crude

These factors have a significant effect on the value of any particular barrel of crude. Despite this heterogeneity, the world economy has established a robust market for crude oil by establishing benchmarks, such as [WTI (West Texas Intermediate) and Brent crude](https://www.cmegroup.com/education/articles-and-reports/key-benchmarks-for-worldwide-oil-prices).

These benchmarks define specific ranges of sweetness, density, etc. that are often in high demand. Oil that meets the [thresholds of lightness and sweetness](https://www.cmegroup.com/trading/energy/nymexs-physically-delivered-light-sweet-crude-oil-futures-faq.html) that is delivered to Cushing, Oklahoma is WTI crude (also known as Texas light sweet, for these reasons). Commodity traders are able to trade futures against the spot price of WTI crude at Cushing and expect exposure to the broader oil market.

[Contracts for non-WTI oil are often priced relative to the WTI price](https://www.cmegroup.com/openmarkets/energy/2025/Why-Growth-in-US-Crude-Exports-is-Synonymous-with-Growth-of-NYMEX-WTI.html). For example, an oil refinery may negotiate a deal with a crude supplier where the price of the oil on any given day is the price of WTI, plus or minus some adjustment (based on the kind of oil being delivered):

$$
\text{Price per barrel}=\text{WTI}+\$2
$$

This allows for crude variants to have a "market efficient" price without needing tons of liquidity for that particular variant. Arrangements like this insulate the crude supplier from price risk (the crude supplier doesn't get locked into a bad price). If the refinery wants to insulate themselves against a rising price of WTI, they can transact futures on the market that would keep their price constant, letting a financial firm eat the risk of rising oil prices.

### Lessons for inference

As applied to inference, one could imagine a San Francisco Intermediate benchmark, set every few months. For example, the present-day SFI could be tokens from Deepseek V4.1 Flash 1017, at >150 tokens per second, with TTFT under 0.3 seconds and uptime above 99.9%. Contracts for inference could use the same trick as the oil industry by pegging prices to the day's spot prices on SFI, insulating both inference providers and consumers from the risks of price movement.

Notably, most crude oil transactions are not fulfilled through the market, and the vast majority of WTI futures never actually involve crude oil moving around. Storing and transporting crude oil is expensive, so traders generally prefer to just close out positions with accounting tricks like rollovers rather than moving and storing oil. The important part here is that there is enough [actual oil moving around at Cushing, OK](https://www.cmegroup.com/education/courses/introduction-to-crude-oil/crude-oil-fundamentals/delivery-of-wti-futures) to provide a backbone to a much larger futures market that supports the global crude oil industry. In the same way, SFI needs to be set such that there is enough actual demand for that particular inference configuration to provide efficient prices for the whole world's inference.

Unlike oil, tokens are very cheap to move around, so it could actually be practical to use a marketplace to settle real transactions rather than using it as a financial instrument. It is still relatively impractical to bid on inference capacity at the exact point of sale (an agent query). This is where we can learn from the electricity markets.

# Power markets

I live in San Francisco and pay my power bill to Pacific Gas & Electric (PG\&E). This simple transaction hides an enormously complex system of power generation and delivery responsible for powering the Western United States.

Firstly, PG\&E is only responsible for the wires, meters, and billing. My power actually comes from [CleanPowerSF, San Francisco's public electricity procurement program](https://cleanpowersf.org/how-it-works). CleanPowerSF buys electricity from power generators on varying timeframes to meet demand from consumers like me, and then uses PG\&E to deliver the power to my house and collect payments.

Take, for example, my power consumption between 6 and 7 p.m. on December 6, 2026. The day before, on December 5th, CleanPowerSF will forecast electricity demand for all of its customers, for each our of the day. It will submit that demand to the [California Independent System Operator, or CAISO](https://www.caiso.com/market-operations/products-services). The power suppliers will all submit their generation capacity and price for that hour. For example, here's a theoretical lineup of electricity generators with prices:

| Supplier              | Available power | Offer price | Power selected |
| --------------------- | --------------: | ----------: | -------------: |
| Solar plant           |           50 MW |      \$0/MWh |          50 MW |
| Lower-cost gas plant  |           30 MW |     \$40/MWh |          30 MW |
| Higher-cost gas plant |           40 MW |     \$90/MWh |          20 MW |
| **Total selected**    |                 |             |     **100 MW** |

CAISO will add up all of the demand from wholesale power buyers (like CleanPowerSF) and get some number for total power demand, for each hour. Let's say there's 100 MW of demand for power for that particular hour: this means that the higher-cost gas plant is needed. CAISO will settle the transaction at \$90/MWh for every provider. Even though the solar plant offered its power for free, they will get paid at the market clearing price, which is \$90/MWh.

![](/images/blog/tokenomics/2a057f2c55b08c0d3d67.png)
*Note: the real wholesale power market is more complicated than this, but generally follows this pattern.*

The next day, on December 6th, I and my fellow San Franciscans may decide to run electric heating more than expected. CleanPowerSF thus needs to buy additional power off the [spot market, potentially at a premium](https://www.caiso.com/todays-outlook/prices) compared to the price settled in the day-ahead market from December 5.

Power suppliers like CleanPowerSF can also enter into [long-term agreements with generators to hedge against price changes](https://betterbuildingssolutioncenter.energy.gov/financing-navigator/option/power-purchase-agreement). For example, CleanPowerSF may sign a contract with a solar farm at \$80/MWh - if the market price on a particular day is \$90/MWh, the solar farm will pay CleanPowerSF \$10, while if the market price falls to \$70/MWh, CleanPowerSF will pay \$10. This instrument can help ensure stable prices in the long term.

The key point here is that a robust market can happen without the eventual consumer of the power (me) ever being aware. Additionally, even though electricity is consumed almost instantaneously, the bulk of the transaction can occur on a day-ahead schedule, with only minor fluctuations appearing on the spot market.

### Lessons for inference

![](/images/blog/tokenomics/37dff4664ec703d5891b.png)
Transposing over to inference, a bulk customer for inference (let's say Instinct) could post the next day's demand on an open market, and an inference provider could post their supply of tokens and a price on the same market. During the day, the inference customer and the inference provider don't have to constantly renegotiate their prices every time someone asks their agent to book a reservation. Gaps in the forecast can be patched by a spot market that only involves a small percentage of inference capacity, and the end user can remain blissfully unaware of the financial machinations underlying their beloved agents.

There are other advantages to planning supply and demand for the day ahead. LLM inference is significantly more efficient when traffic is sticky to the same provider, because KV caching. Because of this, it's oftentimes cheaper to keep sending your traffic to the same inference provider, even when another provider offers a cheaper price. Optimizing this sort of [sticky routing is done on spot markets like OpenRouter](https://openrouter.ai/blog/tutorials/prompt-caching-sticky-routing/), but could be made more efficient at scale (and improve cache hit rates) if routing is able to see projected demand a day ahead of time.

# Other musings on inference markets

## Licensing and open weights

Remember how the open-weight training labs release their model weights for free? Most of these labs are Chinese - part of the reason they release their model weights is to grow adoption of their models in the US and worldwide. [Deepseek](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/12b5c3a462cdaf73dfced279a50adc7c2bb4a9c1/LICENSE) doesn't collect any money from a third-party inference provider serving their model on OpenRouter. Another oft-stated reason is geopolitical: China wants to reduce the market share of US-based frontier labs like Anthropic and OpenAI. As of today, only one American lab releases model weights close to the frontier ([Thinking Machines](https://thinkingmachines.ai/news/introducing-inkling/)).

I can see a future where labs are incentivized to share their model weights with many inference providers, who all compete to offer high quality inference at the lowest price. In the present day, there's not really any direct monetary motivation for a lab to release an open-weight model, but that doesn't have to be true!

A system could be set up such that inference providers pay a fixed royalty to the model training lab for every token sold. Model training labs could earn back their capital expenditures by releasing good models that induce lots of token demand. This could incentivize more companies to try training frontier LLMs, in the hopes of making back their money through royalties.

This will probably never happen for practical reasons, but it's interesting to think about.

## Security

There have been several high profile security incidents involving inference providers in the last few weeks. I won't talk about how they can be prevented, but customers may be reasonably scared to hand over their inference demands to random providers on OpenRouter without proper security vetting. Some entity needs to run really good security audits on inference providers to help maintain customer confidence. I suspect that this would also be good for business - customers may be willing to pay more for inference when they can be sure that their data is actually being kept safe. Additionally, there should be some form of insurance contract against cyber incidents such that customers can get paid if there is some sort of breach. A certification is one thing, but dollars and cents will motivate responsible behavior better than anything else.

Prime Intellect, a large inference provider, [recently disclosed](https://auditcommons.org/news/prime-intellect-model-substitution-incident/) that attackers replaced their served version of Deepseek V4.1 Flash with an abliterated version of the same model (abliteration of a model removes its safeguards, allowing LLMs to perform *evil actions* as defined by whoever set up the safeguards in the first place). Prime Intellect served this model for 53 hours (!) without anyone realizing. As the inference market matures, marketplaces must ensure that customers are getting the product they think they are buying.

## Why I'm writing about markets

Good markets require a lot of effort from participants - buyers and sellers have to be ready to provide accurate quotes for the assets being traded, and the marketplace itself needs to maintain complex infrastructure with extremely reliable uptime to function properly. The benefits of having a "good" market are efficient price discovery and liquidity for the assets being traded. [It only makes sense to have a market when the benefits outweigh the costs](https://www.nobelprize.org/prizes/economic-sciences/1991/coase/lecture/).

In the past, benefits have only outweighed costs for a limited number of assets that were both "easy" to trade and had extremely high transaction volume (in both dollars and number of transactions). Things like stocks, benchmark crude oil, wheat, etc. are relatively fungible, important to our economy, and transacted constantly by entities around the world.

I think the emergence of agents and artificial superintelligence (ASI) will make markets much, much easier to deal with from all sides, while keeping the benefits. Buyers and sellers can use superintelligent agents to quote accurate prices, and building the software stack required to keep a marketplace running 24/7 is orders of magnitude easier today than it was twenty years ago. I believe that marketplaces will emerge around all sorts of assets over the next few years.

For the sake of argument, we'll take an extreme example - toilet paper. Right now, toilet paper manufacturers set prices for toilet paper with the goal of maximizing earnings. That profit maximization process involves estimating toilet paper demand as well as willingness to pay, and modeling the effect of competition, all with relatively sparse data. Errors in pricing have a real cost to the value generated by the transaction. Set the price too high and you miss out on a block of transactions that would have generated some consumer surplus - set the price too low, and the business loses out on profit while people get toilet paper for cheaper than they would have been willing to pay. Effective price discovery has tangible benefits.

If we assume Charmin and its customers will gain access to superintelligent agents within the next few years, we could vastly improve price discovery by having the agents instantaneously bid against each other over the rolls of toilet paper, arriving at some perfectly efficient price every few seconds. This example is obviously simplified and contrived, but illustrates the fact that economic systems designed for humans may become rapidly deprecated as superintelligent agents start transacting in the economy at scale.

It's really hard to reason about a world with AGI/ASI. I'm trying to build up my "mental agility": I want to be able to reason about the future well under rapidly changing assumptions. It's a difficult but rewarding exercise.
