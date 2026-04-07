# QA Checklist — CX Review Thematic Analysis Tool

Run this checklist via Chrome after every screen change.

## Upload Screen
- [ ] Page loads at http://localhost:3000 without errors
- [ ] File input accepts only `.csv` files
- [ ] Uploading `data/sample-reviews.csv` shows upload success with review count
- [ ] Non-CSV file upload shows a clear error message
- [ ] After upload, "Analyse" button is visible and clickable

## Analysis
- [ ] Clicking Analyse triggers processing state (spinner or status indicator)
- [ ] Status polls until complete (no manual refresh needed)
- [ ] On completion, user is navigated to the dashboard

## Dashboard
- [ ] Total review count is displayed prominently
- [ ] Theme distribution chart renders (bar or pie) with all themes labelled
- [ ] Sentiment breakdown chart renders (Positive / Negative / Neutral)
- [ ] Charts are not empty or broken

## Results Table
- [ ] Table shows columns: review_id, product, review_text, theme, sentiment, key_phrases
- [ ] All 30 rows visible (or paginated)
- [ ] Theme filter works — selecting a theme filters the table rows
- [ ] Sentiment filter works — selecting a sentiment filters the table rows

## Theme Detail
- [ ] Clicking a theme navigates to a detail view
- [ ] Detail view shows only reviews for that theme
- [ ] Back navigation returns to dashboard

## General
- [ ] No console errors in Chrome DevTools
- [ ] App is responsive at 1280×800
- [ ] No hardcoded API keys visible in browser network tab
