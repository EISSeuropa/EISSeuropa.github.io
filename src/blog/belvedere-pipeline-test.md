---
title: "Belvedere pipeline test: a dry run"
date: 2027-01-05
author: EISS test
authorNote: Test post, not for publication
summary: "A test post to check the Belvedere publishing pipeline. It is never merged."
draft: 1Fz4QO0db2IQTKAgkwhWFkJHm1xcVeJylznIz8Keskds
---

<p class="lead">This is the lede of a test post. It checks that the pipeline reads a Google Doc, translates it and opens a pull request. Nothing here will be published. The pull request is closed after review.</p>

## **What the test covers**

The run exports this Doc as Markdown, writes the English post, asks Claude for French and German versions, adds a news item and draws the square image. A [link to the EISS website](https://www.eiss-europa.com/) checks that links stay links.

## **What it does not cover**

Merging, the deploy on the publication day and the LinkedIn post are not tested here.
