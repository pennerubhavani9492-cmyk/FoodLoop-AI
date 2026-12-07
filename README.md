# FoodLoop AI Datasets

> **Notice:** `sample_food_data.csv` and `sample_demand_data.csv` contain **synthetic demonstration data** generated for training and evaluating baseline regression models in FoodLoop AI. They contain **no real personal, customer, or proprietary restaurant records**.

## Integrating Real Restaurant Datasets

To retrain the surplus predictor with real operational records, prepare a CSV file with the following columns:

- `day_of_week`: `Monday` .. `Sunday`
- `category`: `Cooked Meals`, `Bakery & Bread`, `Fresh Produce`, `Dairy & Refrigerated`, `Packaged & Dry Goods`, `Beverages`
- `is_event`: `0` or `1`
- `event_scale`: `None`, `Small`, `Medium`, `Large`
- `food_preparation_qty_kg`: numeric (kg prepared)
- `food_sold_qty_kg`: numeric (kg sold)
- `historical_surplus_qty_kg`: numeric (observed surplus in kg)

You can upload the CSV via `POST /api/ai/retrain-surplus` (Admin / Provider) or replace `dataset/sample_food_data.csv`.
